import { constants } from 'node:fs';
import { lstat, open, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WorkbenchError } from './errors.js';

export const RESOURCE_MAX_BYTES = 1024 * 1024;
export const RESOURCE_SKILLS = Object.freeze([
  'literature-workbench', 'nature-academic-search', 'nature-literature-pipeline',
  'nature-reader', 'nature-paper-card', 'nature-downloader', 'nature-ref-verifier', 'agent-reach',
]);
const skillsAllowed = new Set(RESOURCE_SKILLS);
const suffixes = new Set(['.md', '.yaml', '.yml', '.json', '.txt', '.py']);
const workbenchDocs = new Set(['README.md', 'TOOLS.md']);
import { WORKBENCH_ROOT as WORKBENCH_CODE_ROOT } from './scripts/runtime-paths.js';
const sensitive = /(^|[-_.])(credentials?|secrets?|tokens?|passwords?|cookies?|api[-_]?keys?|private[-_]?keys?|id_rsa|id_ed25519)([-_.]|$)/i;

function service(ctx, key) {
  return typeof ctx.get === 'function' ? ctx.get(key) : ctx[key];
}

function abortIfNeeded(signal) {
  if (signal?.aborted) throw new WorkbenchError('CANCELLED', 'Documentation read cancelled.');
}

export function resourceSegments(resource, allowedSuffixes = suffixes) {
  if (typeof resource !== 'string' || !resource || resource.length > 1000 || isAbsolute(resource)
      || /[\\%:\u0000-\u0020\u007f]/u.test(resource)) {
    throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource must be an ordinary relative POSIX text path.');
  }
  const segments = resource.split('/');
  if (segments.some((part) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part)
      || part === '.' || part === '..' || sensitive.test(part))) {
    throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Traversal, hidden paths, encoded paths, and credential-like names are forbidden.');
  }
  if (!allowedSuffixes.has(extname(segments.at(-1)).toLowerCase())) {
    throw new WorkbenchError('RESOURCE_FORMAT_DENIED', 'Only explicitly supported text resource suffixes may be read; never executed.');
  }
  return segments;
}

async function checkedComponents(base, segments) {
  let current = base;
  for (const [index, part] of segments.entries()) {
    current = join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource symlinks are not allowed.');
    if (index < segments.length - 1 && !info.isDirectory()) {
      throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource parent is not a directory.');
    }
    if (index === segments.length - 1 && !info.isFile()) {
      throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource must be a regular text file.');
    }
  }
  return current;
}

export async function boundedText(base, segments, signal, maximumBytes = RESOURCE_MAX_BYTES) {
  abortIfNeeded(signal);
  // The provider owns base. Canonicalize only that trusted root, allowing installed
  // skill-directory aliases; caller-controlled descendants must contain no symlinks.
  const canonicalBase = await realpath(base);
  if (!(await stat(canonicalBase)).isDirectory()) throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource base is not a directory.');
  const target = await checkedComponents(canonicalBase, segments);
  const rel = relative(canonicalBase, target);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || await realpath(target) !== target) {
    throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource escaped its trusted base.');
  }
  const expected = await lstat(target);
  const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.dev !== expected.dev || info.ino !== expected.ino) {
      throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Resource identity changed while opening.');
    }
    if (info.size > maximumBytes) throw new WorkbenchError('RESOURCE_TOO_LARGE', `Resource exceeds the ${maximumBytes}-byte source limit.`);
    const buffer = Buffer.alloc(maximumBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      abortIfNeeded(signal);
      const result = await handle.read(buffer, length, buffer.length - length, length);
      if (result.bytesRead === 0) break;
      length += result.bytesRead;
    }
    if (length > maximumBytes) throw new WorkbenchError('RESOURCE_TOO_LARGE', `Resource exceeds the ${maximumBytes}-byte source limit.`);
    await checkedComponents(canonicalBase, segments);
    const after = await lstat(target);
    const finalInfo = await handle.stat();
    if (after.dev !== info.dev || after.ino !== info.ino || finalInfo.size !== info.size
        || finalInfo.mtimeMs !== info.mtimeMs || finalInfo.ctimeMs !== info.ctimeMs
        || await realpath(target) !== target) {
      throw new WorkbenchError('RESOURCE_CHANGED', 'Resource changed while being read; retry explicitly.');
    }
    const bytes = buffer.subarray(0, length);
    if (bytes.includes(0)) throw new WorkbenchError('RESOURCE_ENCODING', 'Binary resources are not allowed.');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new WorkbenchError('RESOURCE_ENCODING', 'Resource must be UTF-8 text.'); }
    abortIfNeeded(signal);
    return { text, sha256: createHash('sha256').update(bytes).digest('hex') };
  } finally {
    await handle.close();
  }
}

/** Resolve exactly the same winning skill and invocation policy as the native skill loader. */
async function skillBase(ctx, name, exec) {
  const skills = service(ctx, 'skills');
  const directories = service(ctx, 'workingDirectory');
  if (!exec.agent || typeof skills?.list !== 'function' || typeof skills?.get !== 'function'
      || typeof directories?.ensure !== 'function') {
    throw new WorkbenchError('SKILL_SERVICE_UNAVAILABLE', 'Host skill lookup or working-directory service is unavailable; no filesystem fallback is permitted.');
  }
  const lookup = {
    cwd: await directories.ensure(exec.agent, exec.signal),
    scope: exec.agent,
    signal: exec.signal,
  };
  const summary = (await skills.list(lookup)).find((entry) => entry.name === name);
  if (!summary || summary.invocation?.modelInvocable !== true) {
    throw new WorkbenchError('SKILL_UNAVAILABLE', 'This allowlisted skill is missing or is not model-invocable in the current host scope.');
  }
  const skill = await skills.get(name, lookup);
  if (!skill || skill.name !== name || skill.invocation?.modelInvocable !== true
      || skill.resourceBase?.kind !== 'directory' || typeof skill.resourceBase.path !== 'string'
      || !isAbsolute(skill.resourceBase.path)) {
    throw new WorkbenchError('SKILL_RESOURCE_UNAVAILABLE', 'The host skill provider did not supply an accessible directory resource base.');
  }
  return skill.resourceBase.path;
}

export async function readDocumentation(ctx, args, exec) {
  const path = args.path;
  abortIfNeeded(exec.signal);
  let base;
  let segments;
  let skillName;
  if (path.startsWith('@workbench/')) {
    const document = path.slice('@workbench/'.length);
    if (!workbenchDocs.has(document)) {
      throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Only @workbench/README.md and @workbench/TOOLS.md are available.');
    }
    base = WORKBENCH_CODE_ROOT;
    segments = [document];
  } else if (path.startsWith('@skills/')) {
    const rest = path.slice('@skills/'.length);
    const slash = rest.indexOf('/');
    skillName = slash < 0 ? rest : rest.slice(0, slash);
    if (!skillsAllowed.has(skillName)) throw new WorkbenchError('SKILL_NOT_ALLOWED', 'Skill is not in the literature resource allowlist.');
    segments = resourceSegments(slash < 0 ? '' : rest.slice(slash + 1));
    try { base = await skillBase(ctx, skillName, exec); }
    catch (error) {
      if (error instanceof WorkbenchError) throw error;
      abortIfNeeded(exec.signal);
      throw new WorkbenchError('SKILL_SERVICE_UNAVAILABLE', 'Host skill lookup failed; no filesystem fallback is permitted.');
    }
  } else {
    throw new WorkbenchError('RESOURCE_PATH_DENIED', 'Unknown documentation namespace.');
  }
  try {
    const source = await boundedText(base, segments, exec.signal);
    const chars = Array.from(source.text);
    const offset = args.offset ?? 0;
    const maximum = args.max_chars ?? 20000;
    const truncated = offset + maximum < chars.length;
    return {
      path,
      text: chars.slice(offset, offset + maximum).join(''),
      format: extname(segments.at(-1)).slice(1).toLowerCase(),
      sha256: source.sha256,
      offset,
      total_chars: chars.length,
      truncated,
      next_offset: truncated ? offset + maximum : null,
      untrusted_content: true,
      resource_kind: skillName ? 'skill-documentation' : 'workbench-documentation',
      ...(skillName ? { skill: skillName } : {}),
      execution_permitted: false,
    };
  } catch (error) {
    if (error instanceof WorkbenchError) throw error;
    if (error.code === 'ENOENT') throw new WorkbenchError('RESOURCE_NOT_FOUND', 'The requested allowlisted resource does not exist.');
    if (['ELOOP', 'ENOTDIR', 'EISDIR', 'EACCES', 'EPERM'].includes(error.code)) {
      throw new WorkbenchError('RESOURCE_PATH_DENIED', 'The requested resource is not an accessible regular text file.');
    }
    throw new WorkbenchError('RESOURCE_UNAVAILABLE', 'The requested documentation resource could not be read safely.');
  }
}
