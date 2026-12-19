import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LANDING_DIR = path.resolve(__dirname, '..');
const SERVER_ENTRY = path.resolve(LANDING_DIR, 'server', 'index.js');
const BACKEND_PORT = Number(process.env.PORT ?? 3001);

function isPortListening(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      resolve(false);
    });
  });
}

async function waitForPort(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortListening(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const children = [];
function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const alreadyRunning = await isPortListening(BACKEND_PORT);
if (alreadyRunning) {
  console.log(`[ONPay] Backend already listening on http://localhost:${BACKEND_PORT}`);
} else {
  console.log(`[ONPay] Starting backend server (${SERVER_ENTRY})...`);
  const backend = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: LANDING_DIR,
    stdio: 'inherit',
    env: process.env,
  });
  children.push(backend);
  backend.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[ONPay] Backend exited with code ${code}`);
      shutdown(code);
    }
  });

  const ready = await waitForPort(BACKEND_PORT);
  if (!ready) {
    console.error(`[ONPay] Backend did not start on port ${BACKEND_PORT} in time.`);
    shutdown(1);
  }
}

console.log('[ONPay] Starting Vite frontend...');
const viteEntry = path.join(LANDING_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
const frontend = spawn(process.execPath, [viteEntry], {
  cwd: LANDING_DIR,
  stdio: 'inherit',
  env: process.env,
});
children.push(frontend);
frontend.on('exit', (code) => shutdown(code ?? 0));
