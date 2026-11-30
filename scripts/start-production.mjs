import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let projectRoot = path.dirname(fileURLToPath(import.meta.url));
while (!existsSync(path.join(projectRoot, 'package.json'))) {
  const parent = path.dirname(projectRoot);
  if (parent === projectRoot) throw new Error('Could not locate the project package.json.');
  projectRoot = parent;
}

const nextBin = path.join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
const tsxBin = path.join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const workerFile = path.join(projectRoot, 'src', 'worker.ts');
const children = [];
let stopping = false;

function start(name, args) {
  const child = spawn(process.execPath, args, {
    env: process.env,
    stdio: 'inherit',
  });
  children.push(child);
  child.on('error', (error) => {
    console.error(`[${name}] Failed to start:`, error);
    shutdown(1);
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`[${name}] Exited unexpectedly (${signal || code}).`);
    shutdown(1);
  });
  console.log(`[production] Started ${name} (PID ${child.pid}).`);
}

function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    process.exit(code);
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

start('web', [nextBin, 'start']);
if (process.env.RUN_YOUTUBE_WORKER === 'true') {
  start('youtube-worker', [tsxBin, workerFile]);
} else {
  console.log('[production] YouTube background worker is disabled; use the admin dashboard to sync on demand.');
}
