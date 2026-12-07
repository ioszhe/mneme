#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, '../node_modules/@modusensus/dsh-mneme');
const serveBin = resolve(pkgRoot, 'bin/dsh-mneme-serve.mjs');
const mcpBin = resolve(pkgRoot, 'bin/dsh-mneme-mcp.mjs');
const memoryDir = process.env.MNEME_MEMORY_DIR || resolve(os.homedir(), '.dsh/memory');
const dbPath = resolve(memoryDir, 'memory.db');

function readExternalApiConfig() {
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM user_settings WHERE key = 'external_api'")
      .get();
    db.close();
    if (row?.value) {
      return JSON.parse(row.value);
    }
  } catch {
    // ignore
  }
  return { port: 8790, host: '127.0.0.1', token: '' };
}

async function isPortUp(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return true;
  } catch {
    return false;
  }
}

async function ensureServeRunning(url) {
  if (await isPortUp(url)) return;
  const child = spawn(
    process.execPath,
    [serveBin, '--memory-dir', memoryDir],
    {
      detached: true,
      stdio: 'ignore',
      env: process.env,
    }
  );
  child.unref();

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (await isPortUp(url)) return;
  }
}

const cfg = readExternalApiConfig();
const host = cfg.host || '127.0.0.1';
const port = cfg.port || 8790;
const url = process.env.MNEME_URL || `http://${host}:${port}`;
const token = process.env.MNEME_TOKEN || process.env.DSH_MNEME_TOKEN || cfg.token || '';

await ensureServeRunning(url);

const mcp = spawn(process.execPath, [mcpBin], {
  stdio: 'inherit',
  env: {
    ...process.env,
    MNEME_URL: url,
    MNEME_TOKEN: token,
  },
});

mcp.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
