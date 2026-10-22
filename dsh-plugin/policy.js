import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { WorkbenchError } from './errors.js';

const readActions = new Set(['status', 'list', 'list-projects', 'read', 'inspect-plan']);

/** Canonicalize a path that may not exist yet, resolving existing symlink ancestors. */
async function canonicalTarget(target) {
  try { return await realpath(target); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = dirname(target);
    if (parent === target) throw error;
    return join(await canonicalTarget(parent), basename(target));
  }
}

/** Inspect only the real caller's policy; configuration and selectors are not grants. */
export async function resolveLibraryAccess(ctx, config, exec) {
  if (exec.signal?.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
  const cwd = exec.agent?.session?.header?.cwd;
  let workspace = typeof cwd === 'string' && isAbsolute(cwd) ? cwd : null;
  let mode = 'unknown';
  const result = (can_write, reason_code, reason) => ({ mode, workspace_root: workspace, can_write, reason_code, reason });
  const service = typeof ctx.get === 'function' ? ctx.get('sandboxPolicy') : ctx.sandboxPolicy;
  if (typeof service?.resolve !== 'function' || !exec.agent?.session) {
    return result(false, 'FILE_POLICY_UNAVAILABLE', 'Host session file policy is unavailable; mutations fail closed.');
  }
  let policy;
  try { policy = await service.resolve({ session: exec.agent.session }); }
  catch { return result(false, 'FILE_POLICY_UNAVAILABLE', 'Cannot resolve the current host session file policy.'); }
  const hasWorkspace = typeof policy?.workspaceRoot === 'string' && isAbsolute(policy.workspaceRoot);
  if (hasWorkspace) workspace = policy.workspaceRoot;
  if (['read-only', 'workspace-write', 'danger-full-access'].includes(policy?.mode)) mode = policy.mode;
  if (mode === 'read-only') return result(false, 'FS_SANDBOX_DENIED', '[sandbox: file access denied under read-only mode] Literature mutations are not permitted. No automatic escalation.');
  if (mode === 'unknown' || (mode === 'workspace-write' && !hasWorkspace)) {
    return result(false, 'FILE_POLICY_UNAVAILABLE', 'Unknown or incomplete host file policy; mutations fail closed.');
  }
  let targets;
  try {
    targets = await Promise.all([config.root, config.vault || join(config.root, 'vault')].map(canonicalTarget));
    if (mode === 'workspace-write') workspace = await realpath(workspace);
  } catch {
    return result(false, 'FILE_POLICY_UNAVAILABLE', 'Cannot safely canonicalize the library and host workspace roots.');
  }
  if (mode === 'workspace-write' && targets.some((target) => {
    const location = relative(workspace, target);
    return location === '..' || location.startsWith(`..${sep}`) || isAbsolute(location);
  })) {
    return result(false, 'FS_SANDBOX_DENIED', '[sandbox: file access denied under workspace-write mode] Both the workbench root and the configured document vault must remain inside the current session workspace. No automatic escalation.');
  }
  if (exec.signal?.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
  return result(true, 'WRITABLE', 'The current session policy permits writing the selected library root and document vault.');
}

/** Re-resolve before every CLI call, including after authorization waits. */
export async function resolveCliPolicy(ctx, config, action, exec) {
  const access = await resolveLibraryAccess(ctx, config, exec);
  if (access.can_write) return { readOnly: false };
  if (readActions.has(action)) return { readOnly: true };
  throw new WorkbenchError(access.reason_code, access.reason);
}
