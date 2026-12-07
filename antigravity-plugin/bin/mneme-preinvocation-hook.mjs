#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';

const MEMORY_DIR = process.env.MNEME_MEMORY_DIR || path.join(os.homedir(), '.dsh', 'memory');
const DB_PATH = path.join(MEMORY_DIR, 'memory.db');
const MARKS_PATH = path.join(os.tmpdir(), 'mneme-agy-prompt-marks.json');

function out(obj) {
  process.stdout.write(JSON.stringify(obj));
}

function readStdin() {
  try {
    const raw = readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function stripTags(text) {
  return String(text || '')
    .replace(/<mneme_context>[\s\S]*?<\/mneme_context>/g, '')
    .replace(/<hindsight_[\s\S]*?<\/hindsight_[^>]+>/g, '')
    .trim();
}

function unwrapUserRequest(text) {
  const m = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  return (m ? m[1] : text).trim();
}

function readLatestPrompt(transcriptPath) {
  if (!transcriptPath) return null;
  let content;
  try {
    content = readFileSync(transcriptPath, 'utf8');
  } catch {
    return null;
  }
  const lines = content.split('\n');
  let latest = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const ev = JSON.parse(line);
      const role = ev.role ?? ev.message?.role ?? ev.type;
      if (role !== 'user' && role !== 'USER_INPUT') continue;
      const raw = ev.content ?? ev.text ?? ev.message?.content ?? ev.message?.text;
      if (typeof raw !== 'string') continue;
      const clean = unwrapUserRequest(stripTags(raw));
      if (clean) latest = { prompt: clean, line: i };
    } catch {
      // ignore malformed jsonl line
    }
  }
  return latest;
}

function claimTurn(conversationId, line) {
  if (!conversationId) return true;
  let marks = {};
  try {
    marks = JSON.parse(readFileSync(MARKS_PATH, 'utf8'));
  } catch {
    marks = {};
  }
  if (typeof marks[conversationId] === 'number' && marks[conversationId] >= line) {
    return false;
  }
  marks[conversationId] = line;
  const keys = Object.keys(marks);
  if (keys.length > 100) {
    for (const k of keys.slice(0, keys.length - 100)) delete marks[k];
  }
  try {
    writeFileSync(MARKS_PATH, JSON.stringify(marks), 'utf8');
  } catch {
    // ignore
  }
  return true;
}

function readExternalApiConfig() {
  try {
    const db = new DatabaseSync(DB_PATH, { readOnly: true });
    const row = db.prepare("SELECT value FROM user_settings WHERE key = 'external_api'").get();
    db.close();
    if (row?.value) return JSON.parse(row.value);
  } catch {
    // ignore
  }
  return { port: 8790, host: '127.0.0.1', token: '' };
}

function fallbackFromSqlite(cwd) {
  const result = { rules: [], profile: '', persona: null, items: [] };
  let db;
  try {
    db = new DatabaseSync(DB_PATH, { readOnly: true });
    const settingsRows = db.prepare("SELECT key, value FROM user_settings WHERE key IN ('rules', 'profile', 'persona')").all();
    for (const r of settingsRows) {
      try {
        if (r.key === 'rules') result.rules = JSON.parse(r.value) || [];
        if (r.key === 'profile') result.profile = String(r.value || '');
        if (r.key === 'persona') result.persona = JSON.parse(r.value);
      } catch {
        // ignore
      }
    }
    const rows = db
      .prepare(
        `SELECT type, title, content, importance, workspace_scope
         FROM memories
         WHERE status = 'active'
           AND importance >= 5
           AND type IN ('preference', 'constraint')
           AND (workspace_scope IS NULL OR workspace_scope = '' OR workspace_scope = ?)
         ORDER BY updated_at DESC
         LIMIT 6`
      )
      .all(cwd || '');
    result.items = rows;
  } catch {
    // ignore
  } finally {
    try { db?.close(); } catch {}
  }
  return result;
}

async function fetchMnemeContext(prompt, cwd) {
  const cfg = readExternalApiConfig();
  const base = process.env.MNEME_URL || `http://${cfg.host || '127.0.0.1'}:${cfg.port || 8790}`;
  const token = process.env.MNEME_TOKEN || process.env.DSH_MNEME_TOKEN || cfg.token || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const qs = new URLSearchParams({
    q: prompt.slice(0, 500),
    topK: '8',
    threshold: '3',
  });
  if (cwd) {
    qs.set('agent_scope', 'standard');
    qs.set('workspace_scope', cwd);
  }

  try {
    const [ctxRes, personaRes] = await Promise.all([
      fetch(`${base}/context?${qs.toString()}`, { headers, signal: AbortSignal.timeout(2500) }),
      fetch(`${base}/persona`, { headers, signal: AbortSignal.timeout(1500) }).catch(() => null),
    ]);
    if (!ctxRes.ok) return fallbackFromSqlite(cwd);
    const ctxData = await ctxRes.json();
    let persona = null;
    if (personaRes?.ok) {
      const pData = await personaRes.json().catch(() => null);
      persona = pData?.persona ?? null;
    }
    return {
      rules: Array.isArray(ctxData.rules) ? ctxData.rules : [],
      profile: typeof ctxData.profile === 'string' ? ctxData.profile : '',
      persona,
      items: Array.isArray(ctxData.items) ? ctxData.items : [],
    };
  } catch {
    return fallbackFromSqlite(cwd);
  }
}

function formatContext({ rules, profile, persona, items }) {
  const sections = [];
  if (rules.length > 0) {
    sections.push('[Mneme 全局规则]\n' + rules.map((r) => `- ${r}`).join('\n'));
  }
  const pDef = persona?.default;
  const personaParts = [];
  if (pDef?.enabled !== false && pDef) {
    if (pDef.name) personaParts.push(`称呼: ${pDef.name}`);
    if (pDef.personality) personaParts.push(`性格: ${pDef.personality}`);
    if (pDef.replyStyle) personaParts.push(`风格: ${pDef.replyStyle}`);
  }
  if (profile) personaParts.push(profile);
  if (personaParts.length > 0) {
    sections.push('[用户画像]\n' + personaParts.join('；'));
  }
  if (items.length > 0) {
    const lines = items.map((m) => {
      const body = String(m.content || '').replace(/\s+/g, ' ').slice(0, 220);
      return `- [${m.type} ★${m.importance ?? 3}] ${m.title}: ${body}`;
    });
    sections.push('[Mneme 相关记忆]\n' + lines.join('\n'));
  }
  if (sections.length === 0) return '';
  return `<mneme_context>\n${sections.join('\n\n')}\n</mneme_context>`;
}

async function main() {
  const ev = readStdin();
  if (!ev) return out({});
  const cwd = Array.isArray(ev.workspacePaths) ? ev.workspacePaths[0] || '' : '';
  const turn = readLatestPrompt(ev.transcriptPath);
  if (!turn || !claimTurn(ev.conversationId, turn.line)) {
    return out({});
  }
  const data = await fetchMnemeContext(turn.prompt, cwd);
  const context = formatContext(data);
  if (!context) return out({});
  return out({
    injectSteps: [{ systemMessage: { systemMessage: context } }],
  });
}

main().catch(() => out({}));
