import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { WorkbenchError } from './errors.js';

const readActions = new Set(['status', 'list', 'list-projects', 'read', 'inspect-plan']);
const readOnly = () => ({ readOnly: true });

/** Canonicalize a path that may not exist yet (e.g. vault/ before init). */
async function canonicalTarget(target) {
  try { return await realpath(target); }
  catch {
    const parent = join(dirname(target), '.');
    return join(await realpath(parent), basename(target));
  }
}

/** Resolve the actual session policy before every CLI call, including after approval waits. */
export async function resolveCliPolicy(ctx, config, action, exec) {
  if (exec.signal?.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
  const safeRead = readActions.has(action);
  const unavailable = (message) => {
    if (safeRead) return readOnly();
    throw new WorkbenchError('FILE_POLICY_UNAVAILABLE', message);
  };
  const service = typeof ctx.get === 'function' ? ctx.get('sandboxPolicy') : ctx.sandboxPolicy;
  if (typeof service?.resolve !== 'function' || !exec.agent?.session) {
    return unavailable('Host session file policy is unavailable; literature mutations fail closed. Safe reads use the no-write CLI path.');
  }
  let policy;
  try { policy = await service.resolve({ session: exec.agent.session }); }
  catch { return unavailable('Cannot resolve the current host session file policy; literature mutations fail closed.'); }
  if (policy?.mode === 'read-only') {
    if (safeRead) return readOnly();
    throw new WorkbenchError('FS_SANDBOX_DENIED', '[sandbox: file access denied under read-only mode] Literature mutations are not permitted. No automatic escalation.');
  }
  if (policy?.mode === 'danger-full-access') return { readOnly: false };
  if (policy?.mode !== 'workspace-write' || typeof policy.workspaceRoot !== 'string' || !isAbsolute(policy.workspaceRoot)) {
    return unavailable('Unknown or incomplete host file policy; literature mutations fail closed.');
  }
  // Both host-local state (root) and the document tree (vault, possibly inside an
  // existing Obsidian vault) must be writable here; a config path is not a grant.
  const documentRoot = config.vault ? config.vault : join(config.root, 'vault');
  let workspace;
  let targets;
  try {
    workspace = await realpath(policy.workspaceRoot);
    targets = await Promise.all([config.root, documentRoot].map((target) => canonicalTarget(target)));
  } catch {
    return unavailable('Cannot safely canonicalize the library and host workspace roots.');
  }
  const escaped = targets.some((target) => {
    const location = relative(workspace, target);
    return location === '..' || location.startsWith(`..${sep}`) || isAbsolute(location);
  });
  if (escaped) {
    if (safeRead) return readOnly();
    throw new WorkbenchError('FS_SANDBOX_DENIED', '[sandbox: file access denied under workspace-write mode] Both the workbench root and the configured document vault must remain inside the current session workspace. This preset does not use temporary-area or automatic escalation exceptions.');
  }
  if (exec.signal?.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
  return { readOnly: false };
}
