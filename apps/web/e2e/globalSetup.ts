import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

async function waitForHttp(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function killProcessTree(proc: ChildProcess | null): void {
  if (!proc?.pid) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      return;
    } catch {
      // Fall through
    }
  }
  try {
    proc.kill('SIGTERM');
  } catch {
    // Already dead
  }
}

export default async function globalSetup() {
  const webRoot = path.resolve(import.meta.dirname, '..');
  const apiRoot = path.resolve(webRoot, '..', 'api');

  const apiProc = spawn(
    process.execPath,
    [
      path.join(apiRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
      '--tsconfig',
      path.join(apiRoot, 'tsconfig.json'),
      path.join(apiRoot, 'scripts', 'e2e-api.ts'),
    ],
    {
      cwd: apiRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );

  const webProc = spawn(
    process.execPath,
    [
      path.join(webRoot, 'node_modules', 'vite', 'bin', 'vite.js'),
      '--port',
      '5174',
      '--strictPort',
      '--host',
      '127.0.0.1',
    ],
    {
      cwd: webRoot,
      env: { ...process.env, VITE_API_PROXY_TARGET: 'http://127.0.0.1:3002' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  try {
    await Promise.all([
      waitForHttp('http://127.0.0.1:3002/api/health', 90_000),
      waitForHttp('http://127.0.0.1:5174/login', 45_000),
    ]);
  } catch (err) {
    killProcessTree(webProc);
    killProcessTree(apiProc);
    throw err;
  }

  return async () => {
    try {
      apiProc.stdin?.write('STOP\n');
      apiProc.stdin?.end();
    } catch {
      // Ignore
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    killProcessTree(webProc);
    killProcessTree(apiProc);
  };
}
