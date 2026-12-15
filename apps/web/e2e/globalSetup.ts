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

  const apiLogs: string[] = [];
  const webLogs: string[] = [];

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
  apiProc.stdout?.on('data', (chunk) => apiLogs.push(String(chunk)));
  apiProc.stderr?.on('data', (chunk) => apiLogs.push(String(chunk)));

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
  webProc.stdout?.on('data', (chunk) => webLogs.push(String(chunk)));
  webProc.stderr?.on('data', (chunk) => webLogs.push(String(chunk)));

  try {
    const exitEarly = (proc: ChildProcess, name: string) =>
      new Promise<never>((_, reject) => {
        proc.once('exit', (code) => {
          if (code !== null && code !== 0) {
            reject(new Error(`${name} exited prematurely with code ${code}`));
          }
        });
      });

    await Promise.race([
      Promise.all([
        waitForHttp('http://127.0.0.1:3002/api/health', 90_000),
        waitForHttp('http://127.0.0.1:5174/login', 45_000),
      ]),
      exitEarly(apiProc, 'e2e-api'),
      exitEarly(webProc, 'vite'),
    ]);
  } catch (err) {
    killProcessTree(webProc);
    killProcessTree(apiProc);
    const detail = [
      err instanceof Error ? err.message : String(err),
      apiLogs.length ? `API logs:\n${apiLogs.join('')}` : 'API logs: <empty>',
      webLogs.length ? `Web logs:\n${webLogs.join('')}` : 'Web logs: <empty>',
    ].join('\n\n');
    throw new Error(detail);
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
