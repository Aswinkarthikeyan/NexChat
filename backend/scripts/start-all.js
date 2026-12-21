/**
 * Zero-dependency production process supervisor for Howdy microservices.
 * Launches Auth (:5001), User (:5002), Conversation (:5003), Message (:5004),
 * and API Gateway + Socket.IO (:PORT || 5000) in a single container/host.
 */
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

const services = [
  { name: 'AUTH', script: 'services/auth-service/server.js' },
  { name: 'USER', script: 'services/user-service/server.js' },
  { name: 'CONV', script: 'services/conversation-service/server.js' },
  { name: 'MSG', script: 'services/message-service/server.js' },
  { name: 'GW', script: 'api-gateway/server.js' },
];

const children = [];
let shuttingDown = false;

const shutdownAll = (signal = 'SIGTERM') => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SUPERVISOR] Received ${signal}, stopping all Howdy services...`);
  for (const child of children) {
    if (!child.killed) child.kill(signal);
  }
  setTimeout(() => process.exit(0), 1500);
};

for (const svc of services) {
  const fullPath = path.join(backendRoot, svc.script);
  const child = spawn(process.execPath, [fullPath], {
    cwd: backendRoot,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => {
    for (const line of String(chunk).split('\n').filter(Boolean)) {
      console.log(`[${svc.name}] ${line}`);
    }
  });
  child.stderr.on('data', (chunk) => {
    for (const line of String(chunk).split('\n').filter(Boolean)) {
      console.error(`[${svc.name}] ${line}`);
    }
  });
  child.on('exit', (code, signal) => {
    console.log(`[SUPERVISOR] ${svc.name} exited (code=${code}, signal=${signal})`);
    if (!shuttingDown && code !== 0) {
      shutdownAll('SIGTERM');
      process.exitCode = code || 1;
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdownAll('SIGINT'));
process.on('SIGTERM', () => shutdownAll('SIGTERM'));
