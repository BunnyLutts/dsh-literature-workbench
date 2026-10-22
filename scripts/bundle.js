#!/usr/bin/env node
/** Build the portable DSH bundle: `npm pack` the allowlisted package files. */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const destination = join(root, 'dist');
mkdirSync(destination, { recursive: true });
execFileSync('npm', ['pack', '--pack-destination', destination], { cwd: root, stdio: 'inherit' });
console.log(`bundle written under ${destination}`);
