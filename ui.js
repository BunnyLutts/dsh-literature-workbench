/**
 * DSH host plugin for the literature workbench.
 *
 * Registers the native tools, the `/literature` command, the bundled skill for
 * every session (no special preset), and one browser RPC endpoint used by the
 * web panel. Writes are plain file work inside the configured Obsidian vault.
 */
import { readFileSync } from 'node:fs';
import { createService, createToolDefinitions, WorkbenchError } from './core.js';
import { withAutomaticReading } from './auto-reading.js';

export const name = 'literature-workbench';
export const inject = ['tools', 'commands'];

const SKILL_URL = new URL('./skill/literature-workbench/SKILL.md', import.meta.url);
const RPC_ENDPOINT = 'literature-workbench.rpc';

/** Parse the tiny frontmatter block of the bundled skill file. */
export function parseSkillFile(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const fields = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const index = line.indexOf(':');
      if (index <= 0) continue;
      const key = line.slice(0, index).trim();
      const value = line.slice(index + 1).trim().replace(/^["']|["']$/g, '');
      if (key) fields[key] = value;
    }
  }
  return { name: fields.name, description: fields.description, content: match ? text.slice(match[0].length) : text };
}

export function createCommand(service) {
  return {
    name: 'literature',
    description: '文献工作台：status / setup / list / read / discussion / read-pages / save-paper / save-note / export-bibtex。<operation> 后可跟 JSON 参数。',
    input: { hint: '<operation> <JSON 参数>' },
    recordInput: false,
    async handler({ rawInput, signal }) {
      let value;
      try {
        if (signal?.aborted) throw new WorkbenchError('CANCELLED', '操作已取消。');
        const body = String(rawInput ?? '').trim();
        const match = /^(\S+)(?:\s+([\s\S]+))?$/.exec(body);
        const op = match?.[1] || 'status';
        const args = match?.[2] ? JSON.parse(match[2]) : {};
        value = { ok: true, data: await service.run(op, args) };
      } catch (error) {
        value = {
          ok: false,
          error: {
            code: typeof error?.code === 'string' ? error.code : 'OPERATION_FAILED',
            message: error?.message || String(error),
          },
        };
      }
      return { kind: value.ok ? 'success' : 'error', text: JSON.stringify(value) };
    },
  };
}

const reply = (rpcId, result) => Response.json({ type: 'server-response', rpcId, result });
const failure = (code, message) => ({ ok: false, error: { code, message, details: {} } });

/**
 * Serve the panel's operations as one exact /api route. The Gateway owns the
 * shared /api interceptor, so exact plugin routes are registered instead; only
 * the authenticated interactive browser peer may call them.
 */
export function registerRpc(ctx, service) {
  return ctx.connection.fetch.register({
    path: `/api/${RPC_ENDPOINT}`,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const admission = ctx.connection.admit(request);
      if ('rejection' in admission) {
        return new Response(admission.rejection === 401 ? 'unauthorized' : 'forbidden', { status: admission.rejection });
      }
      if (admission.peer !== ctx.connection.browserPeer) return new Response('forbidden', { status: 403 });
      let body;
      try { body = await request.json(); }
      catch { return reply('invalid-request', failure('INVALID_REQUEST', '请求体必须是 JSON。')); }
      const rpcId = typeof body?.rpcId === 'string' ? body.rpcId : 'invalid-request';
      if (body?.type !== 'client-request' || body.method !== RPC_ENDPOINT || !Object.hasOwn(body, 'payload')) {
        return reply(rpcId, failure('INVALID_REQUEST', '无效的 RPC 信封。'));
      }
      const payload = body.payload ?? {};
      if (typeof payload.op !== 'string' || !payload.op) return reply(rpcId, failure('INVALID_ARGUMENT', '缺少 op。'));
      try {
        return reply(rpcId, { ok: true, value: await service.run(payload.op, payload.args ?? {}) });
      } catch (error) {
        return reply(rpcId, failure(typeof error?.code === 'string' ? error.code : 'OPERATION_FAILED', error?.message || String(error)));
      }
    },
  });
}

export function apply(ctx, config = {}) {
  const service = createService(config);
  const definitions = withAutomaticReading(createToolDefinitions(ctx, { service }));
  for (const definition of definitions) ctx.tools.register(definition);
  ctx.commands.register(createCommand(service));

  // The skill ships with the plugin and is registered for every session, so no
  // special agent preset is needed: normal sessions can run nature-skills.
  try {
    const skill = parseSkillFile(readFileSync(SKILL_URL, 'utf8'));
    if (skill.name && skill.description && skill.content) {
      if (typeof ctx.inject === 'function') {
        ctx.inject(['skills'], (scope) => {
          scope.effect(() => scope.skills.register({
            name: skill.name,
            description: skill.description,
            content: skill.content,
            // `source` is required by the skill loader's definition validation;
            // the registry does not default it, and a missing value makes the
            // `skill` tool fail even though discovery lists the skill.
            source: 'bundled',
            provider: 'literature-workbench',
          }), 'literature-workbench.skill');
        });
      }
    }
  } catch (error) {
    ctx.logger?.warn?.(`literature-workbench: bundled skill unavailable: ${error.message}`);
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['connection'], (scope) => {
      scope.effect(() => registerRpc(scope, service), 'literature-workbench.rpc');
    });
  }
}
