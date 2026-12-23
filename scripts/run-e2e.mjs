import { spawn } from 'node:child_process';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4300';
const forwardedArgs = process.argv.slice(2);
let server;
let ownsServer = false;

async function isReady() {
  try {
    const response = await fetch(baseURL, { signal: AbortSignal.timeout(1_000) });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await isReady()) return;
    if (server?.exitCode !== null) throw new Error(`Angular test server exited with code ${server.exitCode}.`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Angular test server did not become ready at ${baseURL}.`);
}

function stopServer() {
  if (!ownsServer || !server?.pid) return;
  process.stderr.write('[e2e] Stopping the local Angular server.\n');
  server.kill('SIGTERM');
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopServer();
    process.exit(130);
  });
}

try {
  if (!(await isReady())) {
    ownsServer = true;
    server = spawn(process.execPath, ['./node_modules/@angular/cli/bin/ng.js', 'serve', '--host', '127.0.0.1', '--port', '4300'], {
      stdio: 'inherit',
      windowsHide: true,
    });
    await waitForServer();
  }
  const playwrightCli = process.platform === 'win32'
    ? '.\\node_modules\\.bin\\playwright.cmd'
    : './node_modules/.bin/playwright';
  const test = spawn(playwrightCli, ['test', ...forwardedArgs], {
    env: { ...process.env, PLAYWRIGHT_BASE_URL: baseURL },
    stdio: 'inherit',
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  const exitCode = await new Promise((resolve) => test.once('exit', (code) => resolve(code ?? 1)));
  process.stderr.write(`[e2e] Playwright exited with code ${exitCode}.\n`);
  process.exitCode = exitCode;
} finally {
  stopServer();
}
