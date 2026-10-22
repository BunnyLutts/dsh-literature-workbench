import { createToolDefinitions } from './index.js';
import { TOOL_SPECS } from './schemas.js';
import { registerHumanOperations } from './human-ui.js';

export const name = 'literature-workbench';
export const inject = ['commands', 'tools'];

/** A single application operation shared by native tools and the logged UI command. */
export function createWorkbenchService(ctx, config = {}, dependencies = {}) {
  const definitions = createToolDefinitions(ctx, config, dependencies);
  const byAction = new Map(TOOL_SPECS.map((spec, index) => [spec.action, definitions[index]]));
  return {
    definitions,
    async execute(action, args, execution) {
      const definition = byAction.get(action);
      if (!definition) return { ok: false, error: { code: 'INVALID_ACTION', message: 'Unknown literature operation.' } };
      return definition.execute(args, execution);
    },
  };
}

export function createCommand(service) {
  return {
    name: 'literature',
    description: '文献工作台 / Literature workbench — status, library, projects, drafts, setup and export.',
    input: { hint: '<operation> <JSON arguments>' },
    // Titles, abstracts and local paths are not duplicated into command/run input.
    recordInput: false,
    async handler({ agent, commandId, rawInput, signal }) {
      let value;
      try {
        if (Buffer.byteLength(rawInput) > 1024 * 1024) throw new Error('Input exceeds 1 MiB.');
        const match = /^(\S+)(?:\s+([\s\S]+))?$/.exec(rawInput.trim());
        const action = match?.[1] ?? 'status';
        const args = match?.[2] ? JSON.parse(match[2]) : {};
        value = await service.execute(action, args, { agent, callId: commandId, signal });
      } catch (error) {
        value = { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
      }
      return { kind: value.ok ? 'success' : 'error', text: JSON.stringify(value) };
    },
  };
}

export function apply(ctx, config = {}) {
  const service = createWorkbenchService(ctx, config);
  // Plain service object avoids importing a second Cordis runtime into a local bundle.
  ctx.provide('literatureWorkbench', service);
  ctx.commands.register(createCommand(service));
  // Do not apply the research preset's scoped guard globally.
  for (const definition of service.definitions) ctx.tools.register(definition);
  // Web-only user confirmation is not a native Tool or ordinary command.
  // Registrations disappear with this optional Service scope on unload.
  if (typeof ctx.inject === 'function') ctx.inject(['connection', 'sessionController', 'storage'], browser => {
    browser.effect(() => registerHumanOperations(browser, service));
  });
}
