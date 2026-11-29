import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const nextBin = fileURLToPath(new URL('../node_modules/next/dist/bin/next.js', import.meta.url));
const tsxBin = fileURLToPath(new URL('../node_modules/tsx/dist/cli.mjs', import.meta.url));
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
start('youtube-worker', [tsxBin, 'src/worker.ts']);
