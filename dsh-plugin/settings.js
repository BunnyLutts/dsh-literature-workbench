import { lstat, open } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { WorkbenchError } from './errors.js';

export const SETTINGS_NAME = 'settings.json';
export const SETTINGS_MAX_BYTES = 64 * 1024;

const invalid = (message) => new WorkbenchError('SETTINGS_INVALID', message);
const controls = /[\u0000-\u001f\u007f-\u009f]/u;

/** Read the host-local control file written through the policy-checked CLI. */
export async function readSettings(root) {
  const path = join(root, SETTINGS_NAME);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw invalid('The workbench settings file could not be inspected.');
  }
  if (info.isSymbolicLink()) throw invalid('The workbench settings file must not be a symlink.');
  if (!info.isFile()) throw invalid('The workbench settings path must be a regular file.');
  if (info.size > SETTINGS_MAX_BYTES) throw invalid('The workbench settings file is too large.');
  let raw;
  let handle;
  try {
    handle = await open(path, 'r');
    raw = await handle.readFile('utf8');
  } catch {
    throw invalid('The workbench settings file could not be read.');
  } finally {
    await handle?.close().catch(() => {});
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw invalid('The workbench settings file must contain one JSON object.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some((key) => !['version', 'vault'].includes(key)) || !Object.hasOwn(value, 'version')) {
    throw invalid('The workbench settings file contains unsupported fields.');
  }
  if (value.version !== 1) throw invalid('The workbench settings version is not supported.');
  if (value.vault === null || value.vault === undefined) return { version: 1, vault: null };
  const vault = value.vault;
  if (typeof vault !== 'string' || !vault.trim() || vault.length > 4000 || controls.test(vault) || !isAbsolute(vault)) {
    throw invalid('The configured vault must be one absolute directory path.');
  }
  return { version: 1, vault };
}

/** Host overlay configuration wins; otherwise the human-approved settings file decides. */
export async function effectiveConfig(config) {
  if (config.vault !== null && config.vault !== undefined) return config;
  const stored = await readSettings(config.root);
  return stored.vault ? { ...config, vault: stored.vault } : config;
}
