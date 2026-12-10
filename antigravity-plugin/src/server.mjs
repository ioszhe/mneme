import { existsSync, readFileSync, statSync, watch } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { listDiaryLibrary, readLibraryEntry } from '../node_modules/@modusensus/dsh-mneme/src/diary/library.js';
import { computeHeat } from '../node_modules/@modusensus/dsh-mneme/lib/heat.js';
import { summarizeSkipped } from '../node_modules/@modusensus/dsh-mneme/lib/dream/decisions.js';
import { CAPACITY_WARNING_DEFAULTS } from '../node_modules/@modusensus/dsh-mneme/lib/config.js';
import { STR } from '../node_modules/@modusensus/dsh-mneme/lib/lang.js';
import { inspectDreamTakeoverState, runDreamTakeover } from './dream-takeover.mjs';
import { inspectDiaryTakeoverState, runDiaryTakeover } from './diary-takeover.mjs';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://memory-viewer/app.html';
const DEFAULT_HTML_PATH = resolve(__dirname, '../dist/app.html');
const MAGPIE_BIN = process.env.MAGPIE_BIN || '/Applications/magpie.app/Contents/MacOS/magpie';
const MNEME_LAUNCHER = resolve(__dirname, '../bin/mneme-mcp.mjs');
const MNEME_DIR = process.env.MNEME_MEMORY_DIR || resolve(os.homedir(), '.dsh/memory');
const MNEME_DB_PATH = resolve(MNEME_DIR, 'memory.db');
const HINDSIGHT_URL = process.env.HINDSIGHT_API_URL || 'http://127.0.0.1:9077';

let magpieClient = null;
let magpieConnecting = null;
let mnemeClient = null;
let mnemeConnecting = null;

function openMnemeDb(readOnly = true) {
  return new DatabaseSync(MNEME_DB_PATH, { readOnly });
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function getMagpieClient() {
  if (magpieClient) return magpieClient;
  if (magpieConnecting) return magpieConnecting;
  if (!existsSync(MAGPIE_BIN)) {
    throw new Error(`未检测到 Magpie 客户端（${MAGPIE_BIN}）`);
  }
  magpieConnecting = (async () => {
    const transport = new StdioClientTransport({
      command: MAGPIE_BIN,
      args: ['mcp', 'memory'],
      stderr: 'ignore',
    });
    const client = new Client(
      { name: 'memory-viewer-magpie-bridge', version: '1.1.0' },
      { capabilities: {} }
    );
    transport.onclose = () => {
      magpieClient = null;
    };
    await client.connect(transport);
    magpieClient = client;
    return client;
  })();
  try {
    return await magpieConnecting;
  } finally {
    magpieConnecting = null;
  }
}

async function getMnemeClient() {
  if (mnemeClient) return mnemeClient;
  if (mnemeConnecting) return mnemeConnecting;
  mnemeConnecting = (async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [MNEME_LAUNCHER],
      stderr: 'ignore',
    });
    const client = new Client(
      { name: 'memory-viewer-mneme-bridge', version: '1.1.0' },
      { capabilities: {} }
    );
    transport.onclose = () => {
      mnemeClient = null;
    };
    await client.connect(transport);
    mnemeClient = client;
    return client;
  })();
  try {
    return await mnemeConnecting;
  } finally {
    mnemeConnecting = null;
  }
}

function mapMnemeRow(r, pinnedSet) {
  const parsedTags = safeJsonParse(r.tags, []);
  return {
    id: r.id,
    type: r.type,
    title: r.title || '(无标题)',
    content: r.content || '',
    tags: Array.isArray(parsedTags) ? parsedTags : [],
    importance: r.importance ?? 3,
    createdAt: r.created_at || '',
    updatedAt: r.updated_at || '',
    lastAccessedAt: r.last_accessed_at || '',
    workspaceScope: r.workspace_scope || '',
    agentScope: r.agent_scope || '',
    source: r.source || '',
    archived: Boolean(r.archived),
    pinned: pinnedSet ? pinnedSet.has(r.id) : false,
  };
}

function listMneme({ query, type, status = 'active', sort = 'updated', limit = 50, offset = 0 } = {}) {
  try {
    const db = openMnemeDb(true);
    const pinnedRows = db.prepare('SELECT memory_id FROM pinned_memories').all();
    const pinnedSet = new Set(pinnedRows.map((r) => r.memory_id));

    const conditions = ['COALESCE(forgotten, 0) = 0'];
    const params = [];

    if (status === 'archived') {
      conditions.push('COALESCE(archived, 0) = 1');
    } else if (status === 'pinned') {
      conditions.push('COALESCE(archived, 0) = 0');
      conditions.push('id IN (SELECT memory_id FROM pinned_memories)');
    } else if (status === 'deposited') {
      conditions.push('COALESCE(archived, 0) = 0');
      conditions.push(
        "(id IN (SELECT record_id FROM receipt_chain WHERE kind IN ('merge', 'update') AND verdict = 'live') OR source = 'dream')"
      );
    } else {
      conditions.push('COALESCE(archived, 0) = 0');
    }

    if (type && type !== 'all') {
      conditions.push('type = ?');
      params.push(type);
    }
    if (query && query.trim()) {
      conditions.push('(title LIKE ? OR content LIKE ? OR tags LIKE ?)');
      const like = `%${query.trim()}%`;
      params.push(like, like, like);
    }

    const where = conditions.join(' AND ');
    const orderBy =
      sort === 'created'
        ? 'created_at DESC'
        : sort === 'importance'
          ? 'importance DESC, updated_at DESC'
          : sort === 'accessed'
            ? 'COALESCE(last_accessed_at, updated_at) DESC'
            : 'updated_at DESC';

    const totalRow = db.prepare(`SELECT COUNT(*) as total FROM memories WHERE ${where}`).get(...params);
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const rows = db
      .prepare(
        `SELECT id, type, title, content, tags, importance, created_at, updated_at, last_accessed_at, workspace_scope, agent_scope, source, archived
         FROM memories
         WHERE ${where}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, safeLimit, safeOffset);

    const typeRows = db
      .prepare(
        'SELECT type, COUNT(*) as count FROM memories WHERE COALESCE(forgotten, 0) = 0 AND COALESCE(archived, 0) = 0 GROUP BY type ORDER BY count DESC'
      )
      .all();

    const countsRow = db
      .prepare(
        `SELECT
           SUM(CASE WHEN COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0 THEN 1 ELSE 0 END) as activeCount,
           SUM(CASE WHEN COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=1 THEN 1 ELSE 0 END) as archivedCount
         FROM memories`
      )
      .get();

    db.close();

    return {
      ok: true,
      total: totalRow?.total || 0,
      activeTotal: countsRow?.activeCount || 0,
      archivedTotal: countsRow?.archivedCount || 0,
      pinnedTotal: pinnedSet.size,
      offset: safeOffset,
      limit: safeLimit,
      types: typeRows.map((r) => ({ type: r.type, count: r.count })),
      items: rows.map((r) => mapMnemeRow(r, pinnedSet)),
    };
  } catch (err) {
    return {
      ok: false,
      total: 0,
      activeTotal: 0,
      archivedTotal: 0,
      pinnedTotal: 0,
      offset: 0,
      limit: 50,
      types: [],
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function saveMneme({ title, content, type = 'preference', importance = 4, tags = [], workspaceScope } = {}) {
  const client = await getMnemeClient();
  const args = { content, type, importance };
  if (title) args.title = title;
  if (Array.isArray(tags) && tags.length > 0) args.tags = tags;
  if (workspaceScope) args.workspace_scope = workspaceScope;
  const res = await client.callTool({ name: 'memory_save', arguments: args });
  const text = (res.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { ok: !res.isError, message: text };
}

async function updateMneme({ id, title, content, type, importance, tags, workspaceScope } = {}) {
  const client = await getMnemeClient();
  const args = { id };
  if (title !== undefined) args.title = title;
  if (content !== undefined) args.content = content;
  if (type !== undefined) args.type = type;
  if (importance !== undefined) args.importance = importance;
  if (Array.isArray(tags)) args.tags = tags;
  if (workspaceScope !== undefined) args.workspace_scope = workspaceScope;
  const res = await client.callTool({ name: 'memory_update', arguments: args });
  const text = (res.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { ok: !res.isError, message: text };
}

async function deleteMneme({ id } = {}) {
  const client = await getMnemeClient();
  const res = await client.callTool({ name: 'memory_delete', arguments: { id } });
  const text = (res.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { ok: !res.isError, message: text };
}

function togglePinMneme({ id } = {}) {
  try {
    const db = openMnemeDb(false);
    const existing = db.prepare('SELECT memory_id FROM pinned_memories WHERE memory_id = ?').get(id);
    let pinned = false;
    if (existing) {
      db.prepare('DELETE FROM pinned_memories WHERE memory_id = ?').run(id);
      pinned = false;
    } else {
      db.prepare('INSERT INTO pinned_memories (memory_id, created_at) VALUES (?, ?)').run(
        id,
        new Date().toISOString()
      );
      pinned = true;
    }
    db.close();
    return { ok: true, id, pinned };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function exportMneme({ format = 'json', type = 'all', query = '' } = {}) {
  try {
    const res = listMneme({ query, type, status: 'active', limit: 200, offset: 0 });
    if (!res.ok) return res;
    if (format === 'markdown') {
      const md = res.items
        .map((m) => {
          const tagStr = m.tags.length ? `\nTags: ${m.tags.map((t) => `#${t}`).join(' ')}` : '';
          return `## [${m.type}] ${m.title}\n- ID: ${m.id}\n- Importance: ${m.importance}/5\n- Updated: ${m.updatedAt}${tagStr}\n\n${m.content}\n`;
        })
        .join('\n---\n\n');
      return { ok: true, format: 'markdown', count: res.items.length, content: md };
    }
    return {
      ok: true,
      format: 'json',
      count: res.items.length,
      content: JSON.stringify(res.items, null, 2),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function listMnemeEntities({ query = '', limit = 80 } = {}) {
  try {
    const db = openMnemeDb(true);
    const totalRow = db.prepare('SELECT COUNT(*) as total FROM entities').get();
    const safeLimit = Math.min(Math.max(Number(limit) || 80, 1), 200);
    let rows;
    if (query && query.trim()) {
      const like = `%${query.trim()}%`;
      rows = db
        .prepare(
          `SELECT e.id, e.name, e.type, e.first_seen, e.last_seen, e.mention_count,
                  (SELECT COUNT(*) FROM entity_relations r WHERE r.from_entity = e.id OR r.to_entity = e.id) as rel_count
           FROM entities e
           WHERE e.name LIKE ? OR e.type LIKE ?
           ORDER BY e.mention_count DESC, rel_count DESC
           LIMIT ?`
        )
        .all(like, like, safeLimit);
    } else {
      rows = db
        .prepare(
          `SELECT e.id, e.name, e.type, e.first_seen, e.last_seen, e.mention_count,
                  (SELECT COUNT(*) FROM entity_relations r WHERE r.from_entity = e.id OR r.to_entity = e.id) as rel_count
           FROM entities e
           ORDER BY e.mention_count DESC, rel_count DESC
           LIMIT ?`
        )
        .all(safeLimit);
    }
    db.close();
    return {
      ok: true,
      total: totalRow?.total || 0,
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type || 'entity',
        firstSeen: r.first_seen || '',
        lastSeen: r.last_seen || '',
        mentionCount: r.mention_count || 0,
        relationCount: r.rel_count || 0,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      total: 0,
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function getMnemeEntityDetail({ entityId, name } = {}) {
  try {
    const db = openMnemeDb(true);
    const entity = entityId
      ? db.prepare('SELECT id, name, type, first_seen, last_seen, mention_count FROM entities WHERE id = ?').get(entityId)
      : db
          .prepare('SELECT id, name, type, first_seen, last_seen, mention_count FROM entities WHERE name = ? LIMIT 1')
          .get(name);
    if (!entity) {
      db.close();
      return { ok: false, error: '未找到该实体' };
    }

    const attrs = db
      .prepare(
        `SELECT attr_key, attr_value, confidence, valid_from, valid_until, memory_id
         FROM entity_attrs WHERE entity_id = ? ORDER BY confidence DESC LIMIT 50`
      )
      .all(entity.id);

    const rels = db
      .prepare(
        `SELECT r.id, r.from_entity, r.to_entity, r.relation_type, r.weight, r.memory_id, r.created_at,
                ef.name as from_name, ef.type as from_type,
                et.name as to_name, et.type as to_type
         FROM entity_relations r
         LEFT JOIN entities ef ON r.from_entity = ef.id
         LEFT JOIN entities et ON r.to_entity = et.id
         WHERE r.from_entity = ? OR r.to_entity = ?
         ORDER BY COALESCE(r.weight, 1) DESC, r.created_at DESC
         LIMIT 60`
      )
      .all(entity.id, entity.id);

    const memIds = new Set();
    for (const a of attrs) if (a.memory_id) memIds.add(a.memory_id);
    for (const r of rels) if (r.memory_id) memIds.add(r.memory_id);

    let linkedMemories = [];
    if (memIds.size > 0) {
      const ids = Array.from(memIds).slice(0, 20);
      const placeholders = ids.map(() => '?').join(',');
      linkedMemories = db
        .prepare(
          `SELECT id, type, title, content, importance, updated_at FROM memories
           WHERE id IN (${placeholders}) AND COALESCE(forgotten,0)=0 ORDER BY updated_at DESC`
        )
        .all(...ids);
    } else {
      const like = `%${entity.name}%`;
      linkedMemories = db
        .prepare(
          `SELECT id, type, title, content, importance, updated_at FROM memories
           WHERE (title LIKE ? OR content LIKE ?) AND COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0
           ORDER BY updated_at DESC LIMIT 12`
        )
        .all(like, like);
    }

    db.close();

    return {
      ok: true,
      entity: {
        id: entity.id,
        name: entity.name,
        type: entity.type || 'entity',
        firstSeen: entity.first_seen || '',
        lastSeen: entity.last_seen || '',
        mentionCount: entity.mention_count || 0,
      },
      attrs: attrs.map((a) => ({
        key: a.attr_key,
        value: a.attr_value,
        confidence: a.confidence ?? 1,
        memoryId: a.memory_id || '',
      })),
      relations: rels.map((r) => ({
        id: r.id,
        fromId: r.from_entity,
        fromName: r.from_name || r.from_entity,
        fromType: r.from_type || 'entity',
        toId: r.to_entity,
        toName: r.to_name || r.to_entity,
        toType: r.to_type || 'entity',
        type: r.relation_type,
        weight: r.weight ?? 1,
        direction: r.from_entity === entity.id ? 'out' : 'in',
        memoryId: r.memory_id || '',
      })),
      memories: linkedMemories.map((m) => ({
        id: m.id,
        type: m.type,
        title: m.title || '(无标题)',
        content: m.content || '',
        importance: m.importance ?? 3,
        updatedAt: m.updated_at || '',
      })),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function safeStatusQuery(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function getMnemeDbFileBytes() {
  const sizeOf = (p) => {
    try {
      return statSync(p).size;
    } catch {
      return 0;
    }
  };
  return sizeOf(MNEME_DB_PATH) + sizeOf(`${MNEME_DB_PATH}-wal`) + sizeOf(`${MNEME_DB_PATH}-shm`);
}

function computeReclaimPlan(db, olderThanDays = 7) {
  const days = Math.max(0, Math.min(3650, Number.isFinite(Number(olderThanDays)) ? Math.floor(Number(olderThanDays)) : 7));
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const pageSize = safeStatusQuery(() => db.prepare('PRAGMA page_size').get()?.page_size, 4096) || 4096;
  const freelistPages = safeStatusQuery(() => db.prepare('PRAGMA freelist_count').get()?.freelist_count, 0) || 0;
  const inputsRow = safeStatusQuery(
    () =>
      db
        .prepare(
          "SELECT COUNT(*) AS c, COALESCE(SUM(LENGTH(input)), 0) AS b FROM dream_runs WHERE input IS NOT NULL AND created_at < ? AND run_type != 'organize'"
        )
        .get(cutoff),
    { c: 0, b: 0 }
  );
  const embRow = safeStatusQuery(
    () => db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(LENGTH(embedding)), 0) AS b FROM memories WHERE archived = 1 AND embedding IS NOT NULL').get(),
    { c: 0, b: 0 }
  );
  const distillRow = safeStatusQuery(
    () => db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(LENGTH(text)), 0) AS b FROM distill_records WHERE distilled_at < ?').get(cutoff),
    { c: 0, b: 0 }
  );
  return {
    olderThanDays: days,
    cutoff,
    size: {
      before_bytes: getMnemeDbFileBytes(),
      freelist_bytes: freelistPages * pageSize,
      freelist_pages: freelistPages,
    },
    planned: {
      dream_run_inputs: inputsRow?.c || 0,
      archived_embeddings: embRow?.c || 0,
      distill_records: distillRow?.c || 0,
    },
    column_bytes: {
      dream_run_inputs: inputsRow?.b || 0,
      archived_embeddings: embRow?.b || 0,
      distill_records: distillRow?.b || 0,
    },
  };
}

function estimateMnemeReclaim({ olderThanDays = 7 } = {}) {
  try {
    const db = openMnemeDb(true);
    const plan = computeReclaimPlan(db, olderThanDays);
    db.close();
    return { ok: true, ...plan };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function runMnemeReclaim({ olderThanDays = 7, vacuum = false, confirm = false } = {}) {
  if (!confirm) {
    return { ok: false, error: 'confirm-required' };
  }
  try {
    const db = openMnemeDb(false);
    const started = Date.now();
    const plan = computeReclaimPlan(db, olderThanDays);
    const clearedInputs = safeStatusQuery(
      () =>
        db
          .prepare("UPDATE dream_runs SET input = NULL WHERE input IS NOT NULL AND created_at < ? AND run_type != 'organize'")
          .run(plan.cutoff).changes,
      0
    );
    const clearedEmbeddings = safeStatusQuery(
      () => db.prepare('UPDATE memories SET embedding = NULL WHERE archived = 1 AND embedding IS NOT NULL').run().changes,
      0
    );
    const clearedDistill = safeStatusQuery(
      () => db.prepare('DELETE FROM distill_records WHERE distilled_at < ?').run(plan.cutoff).changes,
      0
    );
    let vacuumRan = false;
    let vacuumError = null;
    if (vacuum) {
      try {
        db.exec('VACUUM');
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        vacuumRan = true;
      } catch (e) {
        vacuumError = e instanceof Error ? e.message : String(e);
      }
    }
    const afterBytes = getMnemeDbFileBytes();
    const durationMs = Date.now() - started;
    let receipt = null;
    try {
      const info = db
        .prepare(
          `INSERT INTO llm_audit_logs (timestamp, trigger_source, operation_type, model_id, status, duration_ms, metadata)
           VALUES (?, 'maintenance', 'storage_reclaim', '-', 'success', ?, ?)`
        )
        .run(
          new Date().toISOString(),
          durationMs,
          JSON.stringify({
            older_than_days: plan.olderThanDays,
            cleared: {
              dream_run_inputs: clearedInputs,
              archived_embeddings: clearedEmbeddings,
              distill_records: clearedDistill,
            },
            size_before: plan.size.before_bytes,
            size_after: afterBytes,
            vacuum: vacuumRan,
            duration_ms: durationMs,
          })
        );
      receipt = Number(info?.lastInsertRowid) || null;
    } catch {
      receipt = null;
    }
    db.close();
    return {
      ok: true,
      olderThanDays: plan.olderThanDays,
      size: {
        before_bytes: plan.size.before_bytes,
        after_bytes: afterBytes,
      },
      cleared: {
        dream_run_inputs: clearedInputs,
        archived_embeddings: clearedEmbeddings,
        distill_records: clearedDistill,
      },
      vacuum: {
        ran: vacuumRan,
        error: vacuumError,
      },
      receipt,
      duration_ms: durationMs,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function resolveMnemeConflict({ id, winner = null, apply = true } = {}) {
  try {
    if (!id) return { ok: false, error: 'missing-id' };
    const db = openMnemeDb(false);
    const row = db.prepare('SELECT * FROM conflict_pending WHERE id = ?').get(id);
    if (!row) {
      db.close();
      return { ok: false, error: 'not-found' };
    }
    const winnerId = winner === 'a' ? row.memory_a : winner === 'b' ? row.memory_b : null;
    const loserId = winner === 'a' ? row.memory_b : winner === 'b' ? row.memory_a : null;
    const now = new Date().toISOString();
    if (apply && winnerId && loserId) {
      const winnerMem = db.prepare('SELECT id, content, archived FROM memories WHERE id = ?').get(winnerId);
      const loserMem = db.prepare('SELECT id, content, archived FROM memories WHERE id = ?').get(loserId);
      if (winnerMem && loserMem && !loserMem.archived) {
        const oldSnippet = [...(loserMem.content || '')].slice(0, 100).join('');
        const nextContent = STR.supersededSuffix.zh(winnerMem.content || '', oldSnippet);
        db.prepare('BEGIN IMMEDIATE').run();
        try {
          db.prepare('UPDATE memories SET content = ?, updated_at = ? WHERE id = ?').run(nextContent, now, winnerId);
          db.prepare('UPDATE memories SET archived = 1, archived_at = COALESCE(archived_at, ?), updated_at = ? WHERE id = ?').run(
            now,
            now,
            loserId
          );
          db.prepare('COMMIT').run();
        } catch (e) {
          try {
            db.prepare('ROLLBACK').run();
          } catch {}
          throw e;
        }
      }
    }
    db.prepare('UPDATE conflict_pending SET resolved_at = ?, resolved_winner = ? WHERE id = ?').run(now, winnerId, id);
    db.close();
    return { ok: true, id, winnerId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function restoreMnemeMemory({ id } = {}) {
  try {
    if (!id) return { ok: false, error: 'missing-id' };
    const db = openMnemeDb(false);
    const now = new Date().toISOString();
    const res = db
      .prepare('UPDATE memories SET archived = 0, archived_at = NULL, updated_at = ? WHERE id = ?')
      .run(now, id);
    db.close();
    return { ok: res.changes > 0, id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function getMnemeStatus() {
  try {
    const db = openMnemeDb(true);
    const counts = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0 THEN 1 ELSE 0 END) as active,
           SUM(CASE WHEN COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=1 THEN 1 ELSE 0 END) as archived,
           SUM(CASE WHEN COALESCE(forgotten,0)=1 THEN 1 ELSE 0 END) as forgotten
         FROM memories`
      )
      .get();

    const byTypeRows = db
      .prepare(
        `SELECT type, COUNT(*) as count FROM memories
         WHERE COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0
         GROUP BY type ORDER BY count DESC`
      )
      .all();

    const pinned = safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM pinned_memories').get()?.c, 0) || 0;
    const entities = safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM entities').get()?.c, 0) || 0;
    const relations = safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM entity_relations').get()?.c, 0) || 0;
    const attrs = safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM entity_attrs').get()?.c, 0) || 0;
    const dreamCount = safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM dream_runs').get()?.c, 0) || 0;
    const conflictCount =
      safeStatusQuery(() => db.prepare('SELECT COUNT(*) as c FROM conflict_pending WHERE resolved_at IS NULL').get()?.c, 0) || 0;

    // Entities breakdown (same 500-row sample as DSH EntitiesStatusCard)
    const entityOrder = ['organization', 'person', 'project', 'technology', 'concept'];
    const entitySlice = safeStatusQuery(
      () => db.prepare('SELECT type FROM entities ORDER BY last_seen DESC, rowid DESC LIMIT 500').all(),
      []
    );
    const entityCountsMap = new Map();
    for (const row of entitySlice) {
      const k = entityOrder.includes(row.type) ? row.type : 'other';
      entityCountsMap.set(k, (entityCountsMap.get(k) || 0) + 1);
    }
    const entityByType = entityOrder
      .concat('other')
      .filter((k) => entityCountsMap.has(k))
      .map((k) => ({ type: k, count: entityCountsMap.get(k) }));

    // Dream status (lastRun + lastConsolidation excluding organize + skippedReasons)
    const dreamRunsRaw = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT id, created_at, status, run_type, input_count, applied, provider, model, error, skipped
             FROM dream_runs ORDER BY created_at DESC LIMIT 12`
          )
          .all(),
      []
    );
    const lastConsolidationRaw = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT id, created_at, status, run_type, input_count, applied, provider, model, error, skipped
             FROM dream_runs WHERE COALESCE(run_type, 'auto') != 'organize' ORDER BY created_at DESC LIMIT 1`
          )
          .get(),
      null
    );
    const toDreamSummary = (r) => {
      if (!r) return null;
      const skippedArr = safeJsonParse(r.skipped, []);
      return {
        id: r.id,
        createdAt: r.created_at || '',
        status: r.status || '',
        runType: r.run_type || 'auto',
        inputCount: r.input_count ?? 0,
        applied: Boolean(r.applied),
        provider: r.provider || '',
        model: r.model || '',
        error: r.error || '',
        skippedReasons: summarizeSkipped(skippedArr),
      };
    };
    const dreamRuns = dreamRunsRaw.map(toDreamSummary);
    const lastRun = dreamRuns[0] || null;
    const lastConsolidation = toDreamSummary(lastConsolidationRaw);

    // Token Flow 7d + 56d (matching store.getLlmAuditStats)
    const since7d = new Date(Date.now() - 7 * 86400000).toISOString();
    const since56d = new Date(Date.now() - 56 * 86400000).toISOString();

    const llmTotals7d = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT COUNT(*) as calls,
                    COALESCE(SUM(input_tokens), 0) as input_tokens,
                    COALESCE(SUM(output_tokens), 0) as output_tokens,
                    COALESCE(SUM(total_tokens), 0) as total_tokens,
                    COALESCE(SUM(cost_usd), 0) as cost_usd,
                    SUM(CASE WHEN status != 'ok' AND status != 'success' THEN 1 ELSE 0 END) as errors
             FROM llm_audit_logs
             WHERE timestamp >= ?`
          )
          .get(since7d),
      { calls: 0, input_tokens: 0, output_tokens: 0, total_tokens: 0, cost_usd: 0, errors: 0 }
    );
    const tokenByOp = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT operation_type AS operation, COUNT(*) AS count,
                    COALESCE(SUM(input_tokens), 0) AS input_tokens,
                    COALESCE(SUM(output_tokens), 0) AS output_tokens,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens
             FROM llm_audit_logs
             WHERE timestamp >= ?
             GROUP BY operation_type
             ORDER BY total_tokens DESC`
          )
          .all(since7d),
      []
    );
    const tokenByDay7d = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT date(timestamp) AS day, COUNT(*) AS count,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens
             FROM llm_audit_logs
             WHERE timestamp >= ?
             GROUP BY date(timestamp)
             ORDER BY day ASC`
          )
          .all(since7d),
      []
    );
    const heatByDay56d = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT date(timestamp) AS day, COUNT(*) AS count,
                    COALESCE(SUM(total_tokens), 0) AS total_tokens
             FROM llm_audit_logs
             WHERE timestamp >= ?
             GROUP BY date(timestamp)
             ORDER BY day ASC`
          )
          .all(since56d),
      []
    );

    // Consolidation 56d sink chart (matching store.getConsolidationStats)
    const sinkAdded = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT date(created_at) AS day, COUNT(*) AS c
             FROM memories
             WHERE created_at >= ? AND (source IS NULL OR source <> 'imported')
             GROUP BY date(created_at)
             ORDER BY day ASC`
          )
          .all(since56d),
      []
    );
    const sinkMerged = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT day, COUNT(*) AS c FROM (
               SELECT date(created_at) AS day, record_id
               FROM receipt_chain
               WHERE created_at >= ? AND kind IN ('merge', 'update') AND verdict = 'live'
               GROUP BY day, record_id
             ) GROUP BY day ORDER BY day ASC`
          )
          .all(since56d),
      []
    );
    const sinkArchived = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT date(archived_at) AS day, COUNT(*) AS c
             FROM memories
             WHERE archived_at IS NOT NULL AND archived_at >= ? AND (source IS NULL OR source <> 'imported')
             GROUP BY date(archived_at)
             ORDER BY day ASC`
          )
          .all(since56d),
      []
    );
    const sinkDayMap = new Map();
    const bumpSink = (rows, key) => {
      for (const r of rows) {
        const d = String(r.day || '');
        if (!d) continue;
        const cur = sinkDayMap.get(d) || { day: d, added: 0, merged: 0, archived: 0 };
        cur[key] = Number(r.c) || 0;
        sinkDayMap.set(d, cur);
      }
    };
    bumpSink(sinkAdded, 'added');
    bumpSink(sinkMerged, 'merged');
    bumpSink(sinkArchived, 'archived');
    const sinkByDay = [...sinkDayMap.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

    // Legacy 9 cards data: Vector + Mirror + Capacity + Heat + Recall
    const vectorEmbedded =
      safeStatusQuery(
        () =>
          db
            .prepare(
              "SELECT COUNT(*) AS c FROM memories WHERE embedding IS NOT NULL AND embedding != '' AND COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0"
            )
            .get()?.c,
        0
      ) || 0;
    const vectorModels = safeStatusQuery(
      () =>
        db
          .prepare(
            "SELECT COALESCE(embedding_model, '') AS model, COUNT(*) AS count FROM memories WHERE embedding IS NOT NULL AND embedding != '' AND COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0 GROUP BY COALESCE(embedding_model, '') ORDER BY count DESC"
          )
          .all(),
      []
    );
    const mirrorRow = safeStatusQuery(() => db.prepare("SELECT * FROM mirror_state WHERE id = 'main'").get(), null);
    let mirrorStatus = 'unknown';
    let mirrorErrCode = null;
    if (mirrorRow) {
      if (mirrorRow.last_error) {
        const e = String(mirrorRow.last_error);
        mirrorErrCode = /enospc|no space/i.test(e) ? 'no-space' : /permission|eacces/i.test(e) ? 'permission' : 'sync-failed';
      }
      mirrorStatus = mirrorRow.dirty || mirrorErrCode ? 'degraded' : 'ok';
    }

    const maintenancePlan = computeReclaimPlan(db, 7);
    const capActive = counts?.active || 0;
    const capArchived = counts?.archived || 0;
    const capTotal = capActive + capArchived;
    const capRatio = capTotal > 0 ? Math.round((capArchived / capTotal) * 1000) / 1000 : null;
    const fileBytes = maintenancePlan.size.before_bytes;
    const capChecks = [];
    if (CAPACITY_WARNING_DEFAULTS.dbSizeWarnMb > 0) {
      const th = CAPACITY_WARNING_DEFAULTS.dbSizeWarnMb * 1048576;
      capChecks.push({ key: 'db_size', status: fileBytes >= th ? 'warn' : 'ok', value_bytes: fileBytes, threshold_bytes: th });
    }
    if (CAPACITY_WARNING_DEFAULTS.archivedRowsWarn > 0) {
      const th = CAPACITY_WARNING_DEFAULTS.archivedRowsWarn;
      capChecks.push({ key: 'archived_rows', status: capArchived >= th ? 'warn' : 'ok', value: capArchived, threshold: th });
    }
    if (CAPACITY_WARNING_DEFAULTS.archivedRatioWarn > 0 && capRatio !== null) {
      const th = CAPACITY_WARNING_DEFAULTS.archivedRatioWarn;
      capChecks.push({ key: 'archived_ratio', status: capRatio >= th ? 'warn' : 'ok', value: capRatio, threshold: th });
    }

    // Heat distribution over recent 200 active memories
    const heatRows = safeStatusQuery(
      () =>
        db
          .prepare(
            'SELECT id, type, created_at, last_accessed_at FROM memories WHERE COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0 ORDER BY updated_at DESC LIMIT 200'
          )
          .all(),
      []
    );
    const nowMs = Date.now();
    let heatHot = 0;
    let heatWarm = 0;
    let heatCold = 0;
    for (const m of heatRows) {
      const hVal = computeHeat(m, nowMs);
      if (hVal >= 0.66) heatHot++;
      else if (hVal >= 0.33) heatWarm++;
      else heatCold++;
    }

    // Recall stats (30d window, matching recall-stats.js)
    const since30dMs = nowMs - 30 * 86400000;
    const since30d = new Date(since30dMs).toISOString();
    const recallRuns = safeStatusQuery(
      () => db.prepare('SELECT id, mode, candidates, created_at FROM recall_runs WHERE created_at >= ? ORDER BY created_at ASC, id LIMIT 50000').all(since30d),
      []
    );
    const hits = new Map();
    let injectRuns = 0;
    let injectedCount = 0;
    for (const rr of recallRuns) {
      const cands = safeJsonParse(rr.candidates, []);
      if (rr.mode === 'inject') {
        injectRuns++;
        injectedCount += Array.isArray(cands) ? cands.length : 0;
      }
      if (Array.isArray(cands)) {
        for (const cand of cands) {
          if (!cand?.id) continue;
          const cur = hits.get(cand.id) || { count: 0, title: cand.title || null };
          cur.count++;
          hits.set(cand.id, cur);
        }
      }
    }
    const allMemsForRecall = safeStatusQuery(
      () =>
        db
          .prepare(
            'SELECT id, type, title, created_at, archived, archived_at, forgotten, content_hash, agent_scope, workspace_scope, sensitivity FROM memories'
          )
          .all(),
      []
    );
    const memTitleById = new Map();
    let zombieActive = 0;
    let zombieCount = 0;
    let exemptCount = 0;
    let archTotal = 0;
    let archInWindow = 0;
    const hashGroups = new Map();
    const exemptMs = 7 * 86400000;
    for (const m of allMemsForRecall) {
      memTitleById.set(m.id, m.title);
      if (m.archived) {
        archTotal++;
        const aMs = Date.parse(m.archived_at || '');
        if (Number.isFinite(aMs) && aMs >= since30dMs) archInWindow++;
        if (m.content_hash) {
          const hk = [m.type || '', m.content_hash, (m.agent_scope || '').trim().toLowerCase(), (m.workspace_scope || '').trim().toLowerCase(), (m.sensitivity || '').trim().toLowerCase()].join('\0');
          hashGroups.set(hk, (hashGroups.get(hk) || 0) + 1);
        }
        continue;
      }
      if (m.forgotten) continue;
      const cMs = Date.parse(m.created_at || '');
      if (!Number.isFinite(cMs) || nowMs - cMs < exemptMs) {
        exemptCount++;
        continue;
      }
      zombieActive++;
      if (!hits.has(m.id)) zombieCount++;
    }
    let compressibleRows = 0;
    for (const n of hashGroups.values()) {
      if (n >= 2) compressibleRows += n - 1;
    }
    const topRecalled = [...hits.entries()]
      .map(([id, h]) => ({ id, title: memTitleById.get(id) || h.title || '—', count: h.count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
      .slice(0, 3);

    // Conflicts Queue (limit 200, ordered by similarity DESC, created_at DESC)
    const conflictRows = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT c.id, c.memory_a, c.memory_b, c.reason, c.similarity, c.created_at
             FROM conflict_pending c
             WHERE c.resolved_at IS NULL
             ORDER BY (c.similarity IS NULL), c.similarity DESC, c.created_at DESC, c.id
             LIMIT 200`
          )
          .all(),
      []
    );
    const conflictSideStmt = db.prepare(
      'SELECT id, title, type, importance, content, created_at, updated_at, archived, forgotten FROM memories WHERE id = ?'
    );
    const readConflictSide = (id) => {
      const m = id ? conflictSideStmt.get(id) : null;
      if (!m) return { id, missing: true };
      return {
        id: m.id,
        missing: false,
        title: m.title || '',
        type: m.type || 'history',
        importance: m.importance ?? null,
        content: m.content || '',
        created_at: m.created_at || null,
        updated_at: m.updated_at || null,
        archived: Boolean(m.archived),
        forgotten: Boolean(m.forgotten),
      };
    };
    const conflictQueueItems = conflictRows.map((r) => ({
      id: r.id,
      reason: r.reason || '',
      similarity: typeof r.similarity === 'number' ? r.similarity : null,
      created_at: r.created_at || '',
      memory_a: readConflictSide(r.memory_a),
      memory_b: readConflictSide(r.memory_b),
    }));

    // Conflict Ledger
    const ledgerTotal = safeStatusQuery(() => db.prepare('SELECT COUNT(*) AS n FROM conflict_ledger').get()?.n, 0) || 0;
    const ledgerTierRows = safeStatusQuery(
      () => db.prepare('SELECT tier, COUNT(*) AS n FROM conflict_ledger GROUP BY tier').all(),
      []
    );
    const ledgerCounts = { dup: 0, 'cross-scope-dup': 0, evolution: 0, conflict: 0 };
    for (const r of ledgerTierRows) {
      if (r.tier in ledgerCounts) ledgerCounts[r.tier] = r.n;
    }
    const ledgerItems = safeStatusQuery(
      () =>
        db
          .prepare(
            'SELECT memory_a, memory_b, tier, similarity, status, first_seen_at, last_seen_at FROM conflict_ledger ORDER BY last_seen_at DESC, rowid DESC LIMIT 8'
          )
          .all(),
      []
    );

    // Workbench: feed + deposited + archived
    const wbFeed = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT id, timestamp, trigger_source, operation_type, status, total_tokens, related_memory_ids, error_message
             FROM llm_audit_logs
             WHERE trigger_source IN ('autoDream', 'autoSummarize')
             ORDER BY timestamp DESC, id DESC
             LIMIT 12`
          )
          .all(),
      []
    );
    const depositedCond =
      "COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=0 AND (id IN (SELECT record_id FROM receipt_chain WHERE kind IN ('merge', 'update') AND verdict = 'live') OR source = 'dream')";
    const depositedTotal = safeStatusQuery(() => db.prepare(`SELECT COUNT(*) AS n FROM memories WHERE ${depositedCond}`).get()?.n, 0) || 0;
    const depositedItems = safeStatusQuery(
      () =>
        db
          .prepare(`SELECT id, type, title, content, created_at, updated_at FROM memories WHERE ${depositedCond} ORDER BY updated_at DESC LIMIT 8`)
          .all(),
      []
    );
    const archivedCond = 'COALESCE(forgotten,0)=0 AND COALESCE(archived,0)=1';
    const archivedTotal = safeStatusQuery(() => db.prepare(`SELECT COUNT(*) AS n FROM memories WHERE ${archivedCond}`).get()?.n, 0) || 0;
    const archivedItems = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT id, type, title, content, created_at, updated_at, archived_at FROM memories WHERE ${archivedCond} ORDER BY COALESCE(archived_at, updated_at) DESC LIMIT 3`
          )
          .all(),
      []
    );

    const activityRows = safeStatusQuery(
      () =>
        db
          .prepare(
            `SELECT substr(created_at, 1, 10) as day, COUNT(*) as count
             FROM memories
             WHERE created_at >= date('now', '-55 days')
             GROUP BY day
             ORDER BY day ASC`
          )
          .all(),
      []
    );

    db.close();

    return {
      ok: true,
      counts: {
        total: counts?.total || 0,
        active: counts?.active || 0,
        archived: counts?.archived || 0,
        forgotten: counts?.forgotten || 0,
        pinned,
        entities,
        relations,
        attrs,
        dreamCount,
        conflictCount,
      },
      dbSizeMb: Number((fileBytes / (1024 * 1024)).toFixed(2)),
      byType: byTypeRows.map((r) => ({ type: r.type, count: r.count })),
      entitiesBreakdown: {
        total: entities,
        sampled: entitySlice.length,
        byType: entityByType,
      },
      token7d: {
        days: 7,
        total_calls: llmTotals7d?.calls || 0,
        input_tokens: llmTotals7d?.input_tokens || 0,
        output_tokens: llmTotals7d?.output_tokens || 0,
        total_tokens: llmTotals7d?.total_tokens || 0,
        total_cost_usd: Number((llmTotals7d?.cost_usd || 0).toFixed(4)),
        by_operation: tokenByOp,
        by_day: tokenByDay7d,
      },
      heat56d: {
        days: 56,
        by_day: heatByDay56d,
      },
      consolidation56d: {
        days: 56,
        by_day: sinkByDay,
      },
      dreamStatus: {
        lastRun,
        lastConsolidation,
        pendingConflicts: conflictCount,
        skippedReasons: (lastConsolidation || lastRun)?.skippedReasons || [],
      },
      dreamTakeover: inspectDreamTakeoverState(),
      diaryTakeover: inspectDiaryTakeoverState(),
      vector: {
        embeddedCount: vectorEmbedded,
        totalCount: counts?.active || 0,
        byModel: vectorModels,
      },
      mirror: {
        status: mirrorStatus,
        dirty: mirrorRow ? Boolean(mirrorRow.dirty) : null,
        last_error: mirrorErrCode,
        last_attempt: mirrorRow?.last_attempt || null,
        success_at: mirrorRow?.success_at || null,
      },
      capacity: {
        status: capChecks.some((c) => c.status === 'warn') ? 'warn' : 'ok',
        file_bytes: fileBytes,
        freelist_bytes: maintenancePlan.size.freelist_bytes,
        active_rows: capActive,
        archived_rows: capArchived,
        archived_ratio: capRatio,
        checks: capChecks,
      },
      heatDistribution: {
        hot: heatHot,
        warm: heatWarm,
        cold: heatCold,
        sample: heatRows.length,
      },
      recallStats: {
        runsScanned: recallRuns.length,
        injectRuns,
        injectedCount,
        slotFillRate: injectRuns > 0 ? injectedCount / (injectRuns * 5) : null,
        activeCount: zombieActive,
        zombieCount,
        exemptCount,
        rate: zombieActive > 0 ? zombieCount / zombieActive : null,
        topRecalled,
        archive: {
          total: archTotal,
          perDay: Math.round((archInWindow / 30) * 100) / 100,
          compressibleRows,
        },
      },
      maintenance: maintenancePlan,
      conflictsQueue: {
        total: conflictCount,
        items: conflictQueueItems,
      },
      conflictLedger: {
        total: ledgerTotal,
        counts: ledgerCounts,
        items: ledgerItems,
      },
      workbench: {
        feed: wbFeed.map((r) => ({
          id: r.id,
          timestamp: r.timestamp || '',
          triggerSource: r.trigger_source || '',
          operationType: r.operation_type || '',
          status: r.status || 'success',
          totalTokens: r.total_tokens || 0,
          depositedCount: safeJsonParse(r.related_memory_ids, []).length,
          errorMessage: r.error_message || '',
        })),
        depositedTotal,
        deposited: depositedItems.map((m) => ({
          id: m.id,
          type: m.type,
          title: m.title || (m.content || '').slice(0, 40),
          createdAt: m.created_at || '',
          updatedAt: m.updated_at || '',
        })),
        archivedTotal,
        archived: archivedItems.map((m) => ({
          id: m.id,
          type: m.type,
          title: m.title || (m.content || '').slice(0, 40),
          createdAt: m.created_at || '',
          updatedAt: m.archived_at || m.updated_at || '',
        })),
      },
      activity56d: activityRows.map((r) => ({ day: r.day, count: r.count })),
      dreamRuns,
      conflicts: conflictQueueItems.slice(0, 20).map((c) => ({
        id: c.id,
        memoryA: c.memory_a?.id || '',
        memoryB: c.memory_b?.id || '',
        titleA: c.memory_a?.title || c.memory_a?.id || '',
        titleB: c.memory_b?.title || c.memory_b?.id || '',
        reason: c.reason || '',
        similarity: c.similarity ?? null,
        createdAt: c.created_at || '',
      })),
      llm7d: {
        calls: llmTotals7d?.calls || 0,
        tokens: llmTotals7d?.total_tokens || 0,
        costUsd: Number((llmTotals7d?.cost_usd || 0).toFixed(4)),
        errors: llmTotals7d?.errors || 0,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function getMnemePersona() {
  try {
    const db = openMnemeDb(true);
    const row = db.prepare("SELECT value FROM user_settings WHERE key = 'persona'").get();
    const facts = db
      .prepare('SELECT id, agent_key, content, status, updated_at FROM profile_facts ORDER BY updated_at DESC LIMIT 30')
      .all();
    db.close();
    const parsed = safeJsonParse(row?.value, { default: {} });
    return {
      ok: true,
      persona: parsed.default || {
        name: '',
        personality: '',
        replyStyle: '',
        scenario: '',
        mesExample: '',
        enabled: true,
      },
      facts,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function saveMnemePersona({ persona } = {}) {
  try {
    const db = openMnemeDb(false);
    const row = db.prepare("SELECT value FROM user_settings WHERE key = 'persona'").get();
    const existing = safeJsonParse(row?.value, { default: {}, byAgent: {}, bySession: {} });
    const next = {
      ...existing,
      default: {
        ...(existing.default || {}),
        ...(persona || {}),
      },
    };
    db.prepare(
      "INSERT INTO user_settings (key, value) VALUES ('persona', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(JSON.stringify(next));
    db.close();
    return { ok: true, persona: next.default };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function getMnemeSettings() {
  try {
    const db = openMnemeDb(true);
    const rows = db.prepare('SELECT key, value FROM user_settings').all();
    const cmds = db.prepare('SELECT id, name, description FROM custom_commands ORDER BY name').all();
    db.close();

    const map = Object.fromEntries(rows.map((r) => [r.key, safeJsonParse(r.value, r.value)]));
    const ext = map.external_api && typeof map.external_api === 'object' ? map.external_api : {};

    return {
      ok: true,
      dbPath: MNEME_DB_PATH,
      rules: Array.isArray(map.rules) ? map.rules : [],
      featureFlags: map.feature_flags && typeof map.feature_flags === 'object' ? map.feature_flags : {},
      externalApi: {
        enabled: Boolean(ext.enabled ?? true),
        host: ext.host || '127.0.0.1',
        port: ext.port || 8790,
        hasToken: Boolean(ext.token),
      },
      customCommands: cmds,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function getMnemeDiaries() {
  try {
    const lib = listDiaryLibrary({ memoryDir: MNEME_DIR });
    return {
      ok: true,
      root: lib.root,
      buckets: lib.buckets || [],
      takeover: inspectDiaryTakeoverState(),
    };
  } catch (err) {
    return {
      ok: false,
      buckets: [],
      takeover: inspectDiaryTakeoverState(),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function getMnemeDiaryEntry({ bucket, date } = {}) {
  try {
    const raw = readLibraryEntry({ memoryDir: MNEME_DIR, bucket, date });
    if (raw === null) {
      return { ok: false, error: 'Diary entry not found' };
    }
    const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    const meta = {};
    let body = raw;
    if (fmMatch) {
      for (const line of fmMatch[1].split(/\r?\n/)) {
        const at = line.indexOf(':');
        if (at > 0) {
          const k = line.slice(0, at).trim();
          const v = line.slice(at + 1).trim();
          if (k) meta[k] = v;
        }
      }
      body = fmMatch[2];
    }
    return { ok: true, bucket, date, meta, body, raw };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function saveMnemeRules({ rules } = {}) {
  try {
    const clean = Array.isArray(rules) ? rules.map((r) => String(r).trim()).filter(Boolean) : [];
    const db = openMnemeDb(false);
    db.prepare(
      "INSERT INTO user_settings (key, value) VALUES ('rules', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(JSON.stringify(clean));
    db.close();
    return { ok: true, rules: clean };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function listMnemeAffective({ person = '', emotion = '', archived = false, limit = 200 } = {}) {
  try {
    const db = openMnemeDb(true);
    const cap = Math.max(1, Math.min(800, Number(limit) || 200));
    const rows = db
      .prepare(
        `SELECT r.*, f.name AS from_name, t.name AS to_name
           FROM entity_relations r
           LEFT JOIN entities f ON f.id = r.from_entity
           LEFT JOIN entities t ON t.id = r.to_entity
          WHERE r.relation_type = 'affective_context'
          ORDER BY r.created_at DESC
          LIMIT ?`
      )
      .all(cap);

    const evidencePool = new Set();
    const parsedRows = rows.map((row) => {
      const meta = safeJsonParse(row.metadata, {}) || {};
      if (Array.isArray(meta.evidence)) {
        for (const id of meta.evidence) {
          if (typeof id === 'string' && id) evidencePool.add(id);
        }
      }
      return { row, meta };
    });

    const aliveEvidence = new Set();
    if (evidencePool.size > 0) {
      const ids = [...evidencePool];
      const placeholders = ids.map(() => '?').join(',');
      const found = db.prepare(`SELECT id FROM memories WHERE id IN (${placeholders})`).all(...ids);
      for (const f of found) aliveEvidence.add(f.id);
    }

    let archivedEdges = 0;
    let skippedEdges = 0;
    const groups = new Map();
    const personF = String(person || '').trim().toLowerCase();
    const emotionF = String(emotion || '').trim().toLowerCase();

    for (const { row, meta } of parsedRows) {
      const isArchived = Boolean(meta.archivedAt);
      if (isArchived) archivedEdges += 1;
      const rawEmotion = String(meta.emotion ?? '').trim();
      if (!rawEmotion) {
        skippedEdges += 1;
        continue;
      }
      if (Boolean(archived) !== isArchived) continue;

      const metaAttribution = String(meta.attribution ?? '').trim();
      const attribution =
        metaAttribution === 'trait' || meta.promotedToTrait === true
          ? 'trait'
          : metaAttribution || 'occasion';
      const canonical = String(meta.normalize_key ?? '').trim() || rawEmotion;
      const key = `${row.from_entity}\u0000${row.to_entity}\u0000${canonical}\u0000${attribution}`;

      if (!groups.has(key)) {
        groups.set(key, {
          k: key,
          person: row.from_name ?? null,
          personId: row.from_entity,
          target: row.to_name ?? null,
          targetId: row.to_entity,
          emotion: canonical,
          attribution,
          promotedToTrait: meta.promotedToTrait === true,
          sessionCount: Number.isFinite(meta.sessionCount) ? meta.sessionCount : null,
          traitSessionCount: Number.isFinite(meta.traitSessionCount) ? meta.traitSessionCount : null,
          evidenceCount: Array.isArray(meta.evidence)
            ? meta.evidence.filter((id) => aliveEvidence.has(id)).length
            : row.memory_id
            ? 1
            : 0,
          firstSeen: row.created_at ?? null,
          lastSeen: row.created_at ?? null,
          why: String(meta.why ?? ''),
          downgradedFrom: meta.downgradedFrom === 'trait' ? 'trait' : null,
          normalizeKey: canonical,
          valence: typeof meta.valence === 'string' ? meta.valence : null,
          originals: [rawEmotion],
          edgeIds: [],
        });
      }

      const g = groups.get(key);
      g.edgeIds.push(row.id);
      if (!g.originals.includes(rawEmotion)) g.originals.push(rawEmotion);
      if (row.created_at && (!g.lastSeen || row.created_at > g.lastSeen)) {
        g.lastSeen = row.created_at;
        g.why = String(meta.why ?? '');
      }
      if (row.created_at && (!g.firstSeen || row.created_at < g.firstSeen)) {
        g.firstSeen = row.created_at;
      }
      if (row.from_name) g.person = row.from_name;
      if (row.to_name) g.target = row.to_name;
      if (Number.isFinite(meta.sessionCount)) {
        g.sessionCount = Math.max(g.sessionCount ?? 0, meta.sessionCount);
      }
      if (Number.isFinite(meta.traitSessionCount)) {
        g.traitSessionCount = Math.max(g.traitSessionCount ?? 0, meta.traitSessionCount);
      }
      if (meta.promotedToTrait === true) g.promotedToTrait = true;
      if (meta.downgradedFrom === 'trait') g.downgradedFrom = 'trait';
    }

    let items = [...groups.values()];
    if (personF) {
      items = items.filter((it) => String(it.person || '').toLowerCase().includes(personF));
    }
    if (emotionF) {
      items = items.filter(
        (it) =>
          String(it.emotion || '').toLowerCase().includes(emotionF) ||
          (Array.isArray(it.originals) && it.originals.some((o) => String(o).toLowerCase().includes(emotionF)))
      );
    }

    items.sort((a, b) => {
      if ((b.attribution === 'trait') !== (a.attribution === 'trait')) {
        return a.attribution === 'trait' ? -1 : 1;
      }
      const bySeen = String(b.lastSeen ?? '').localeCompare(String(a.lastSeen ?? ''));
      if (bySeen !== 0) return bySeen;
      return String(a.k).localeCompare(String(b.k));
    });

    db.close();
    return {
      ok: true,
      items,
      totalEdges: rows.length,
      skippedEdges,
      archivedEdges,
      truncated: rows.length >= cap,
    };
  } catch (err) {
    return { ok: false, items: [], totalEdges: 0, skippedEdges: 0, archivedEdges: 0, truncated: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function applyMnemeAffective({ op, edgeIds, emotion } = {}) {
  try {
    if (!['rename', 'archive', 'restore', 'promote', 'demote'].includes(op)) {
      return { ok: false, error: 'unknown op' };
    }
    const ids = Array.isArray(edgeIds) ? edgeIds.filter((id) => typeof id === 'string' && id).slice(0, 50) : [];
    if (!ids.length) return { ok: false, error: 'edgeIds required' };
    if (op === 'rename' && (typeof emotion !== 'string' || !emotion.trim())) {
      return { ok: false, error: 'emotion required' };
    }

    const db = openMnemeDb(false);
    db.exec(`
      CREATE TABLE IF NOT EXISTS affective_journal (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        edge_id TEXT,
        op TEXT NOT NULL,
        before TEXT,
        after TEXT,
        actor TEXT NOT NULL DEFAULT 'manual'
      );
    `);

    const now = new Date().toISOString();
    const updateStmt = db.prepare('UPDATE entity_relations SET metadata = ? WHERE id = ?');
    const journalStmt = db.prepare(
      'INSERT INTO affective_journal (at, edge_id, op, before, after, actor) VALUES (?, ?, ?, ?, ?, ?)'
    );

    let applied = 0;
    const failures = [];
    for (const id of ids) {
      const row = db.prepare("SELECT * FROM entity_relations WHERE id = ? AND relation_type = 'affective_context'").get(id);
      if (!row) {
        failures.push({ edgeId: id, error: 'not found' });
        continue;
      }
      const meta = safeJsonParse(row.metadata, {}) || {};
      const nextMeta = { ...meta };
      let before = {};
      let after = {};

      if (op === 'rename') {
        const raw = emotion.trim().slice(0, 40);
        before = { emotion: meta.emotion ?? '' };
        after = { emotion: raw };
        nextMeta.emotion = raw;
        nextMeta.normalize_key = raw;
      } else if (op === 'archive') {
        before = { archivedAt: meta.archivedAt ?? null };
        after = { archivedAt: now };
        nextMeta.archivedAt = now;
      } else if (op === 'restore') {
        before = { archivedAt: meta.archivedAt ?? null };
        after = { archivedAt: null };
        delete nextMeta.archivedAt;
      } else if (op === 'promote') {
        before = { promotedToTrait: meta.promotedToTrait === true };
        after = { promotedToTrait: true };
        nextMeta.promotedToTrait = true;
      } else if (op === 'demote') {
        before = { promotedToTrait: meta.promotedToTrait === true };
        after = { promotedToTrait: false };
        delete nextMeta.promotedToTrait;
        delete nextMeta.traitSessionCount;
        if (meta.attribution === 'trait') {
          nextMeta.attribution = 'occasion';
          nextMeta.downgradedFrom = 'trait';
        }
      }

      updateStmt.run(JSON.stringify(nextMeta), id);
      journalStmt.run(now, id, op, JSON.stringify(before), JSON.stringify(after), 'manual');
      applied += 1;
    }

    db.close();
    return { ok: applied > 0 || failures.length === 0, applied, failures };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function listMnemeAffectiveJournal({ limit = 8 } = {}) {
  try {
    const db = openMnemeDb(true);
    const hasTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='affective_journal'").get();
    if (!hasTable) {
      db.close();
      return { ok: true, items: [] };
    }
    const cap = Math.max(1, Math.min(100, Number(limit) || 8));
    const items = db.prepare('SELECT * FROM affective_journal ORDER BY id DESC LIMIT ?').all(cap);
    db.close();
    return { ok: true, items };
  } catch (err) {
    return { ok: false, items: [], error: err instanceof Error ? err.message : String(err) };
  }
}

function parseMagpieLines(rawText) {
  const lines = String(rawText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  let footer = '';

  for (const line of lines) {
    if (line.startsWith('(looked in:')) {
      footer = line;
      continue;
    }
    const m = line.match(
      /^\[([^\]]+)\]\s+([^,]+),\s+([^,]+),(?:\s+(#[^,]+(?:,\s*#[^,]+)*|\#[^,]+))?,?\s*([0-9T:+-]+):\s*(.+)$/
    );
    if (!m) {
      const alt = line.match(/^\[([^\]]+)\]\s+(.+?):\s+(.+)$/);
      if (alt) {
        items.push({
          id: alt[1],
          kind: 'memory',
          scope: 'unknown',
          tags: [],
          timestamp: '',
          content: alt[3],
          why: '',
          raw: line,
        });
      }
      continue;
    }

    const [, id, kind, scope, rawTags, timestamp, rest] = m;
    let content = rest;
    let why = '';
    const whyMatch = rest.match(/^(.*)\s+\(why:\s*([\s\S]+)\)$/);
    if (whyMatch) {
      content = whyMatch[1].trim();
      why = whyMatch[2].trim();
    }
    const tags = rawTags
      ? rawTags
          .split(/\s+/)
          .map((t) => t.replace(/,$/, '').trim())
          .filter((t) => t.startsWith('#'))
      : [];

    items.push({
      id,
      kind: kind.trim(),
      scope: scope.trim(),
      tags,
      timestamp: timestamp.trim(),
      content,
      why,
      raw: line,
    });
  }

  return { items, footer };
}

async function listMagpie({ query, scope = 'all', kind, limit = 50 } = {}) {
  try {
    const client = await getMagpieClient();
    const args = { scope, limit };
    if (query) args.query = query;
    if (kind) args.kind = kind;

    const res = await client.callTool({ name: 'memory_search', arguments: args });
    const text = (res.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('\n');

    let contextText = '';
    try {
      const ctxRes = await client.callTool({ name: 'memory_context', arguments: {} });
      contextText = (ctxRes.content || [])
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('\n');
    } catch {
      // ignore
    }

    const parsed = parseMagpieLines(text);
    return {
      ok: true,
      items: parsed.items,
      footer: parsed.footer,
      context: contextText,
      raw: text,
    };
  } catch (err) {
    return {
      ok: false,
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function saveMagpie({ content, kind = 'preference', scope = 'global', tags = [], why } = {}) {
  const client = await getMagpieClient();
  const args = { content, kind, scope };
  if (Array.isArray(tags) && tags.length > 0) args.tags = tags;
  if (why) args.why = why;
  const res = await client.callTool({ name: 'memory_save', arguments: args });
  const text = (res.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { ok: !res.isError, message: text };
}

async function forgetMagpie({ id } = {}) {
  const client = await getMagpieClient();
  const res = await client.callTool({ name: 'memory_forget', arguments: { id } });
  const text = (res.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { ok: !res.isError, message: text };
}

async function fetchJson(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function listHindsight({ bankId } = {}) {
  try {
    const banksResp = await fetchJson(`${HINDSIGHT_URL}/v1/default/banks`);
    const banks = Array.isArray(banksResp)
      ? banksResp
      : banksResp.banks || banksResp.items || [];
    const normalizedBanks = banks.map((b) =>
      typeof b === 'string'
        ? { id: b, name: b }
        : { id: b.bank_id || b.id || b.name, name: b.name || b.bank_id || b.id }
    );

    const activeBankId = bankId || normalizedBanks[0]?.id || null;
    let pages = [];
    if (activeBankId) {
      try {
        const modelsResp = await fetchJson(
          `${HINDSIGHT_URL}/v1/default/banks/${encodeURIComponent(activeBankId)}/mental-models`
        );
        const rawPages = Array.isArray(modelsResp)
          ? modelsResp
          : modelsResp.items || modelsResp.mental_models || [];
        pages = rawPages.map((p) => ({
          id: p.id || p.page_id || p.name,
          title: p.name || p.title || p.id,
          updatedAt: p.updated_at || p.last_updated || '',
          summary: p.summary || p.description || '',
        }));
      } catch {
        pages = [];
      }
    }

    return {
      ok: true,
      online: true,
      url: HINDSIGHT_URL,
      banks: normalizedBanks,
      activeBankId,
      pages,
    };
  } catch (err) {
    return {
      ok: false,
      online: false,
      url: HINDSIGHT_URL,
      banks: [],
      activeBankId: null,
      pages: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function readHindsightPage({ bankId, pageId } = {}) {
  try {
    const data = await fetchJson(
      `${HINDSIGHT_URL}/v1/default/banks/${encodeURIComponent(bankId)}/mental-models/${encodeURIComponent(pageId)}?detail=content`
    );
    return {
      ok: true,
      id: data.id || pageId,
      title: data.name || data.title || pageId,
      content: data.content || data.body || JSON.stringify(data, null, 2),
      updatedAt: data.updated_at || '',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

const server = new Server(
  { name: 'memory-viewer', version: '1.2.0' },
  { capabilities: { tools: { listChanged: true }, resources: { listChanged: true, subscribe: true } } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: 'Memory Viewer UI',
      description: 'Interactive side-pane dashboard for DSH Mneme, Magpie Memory, and Hindsight',
      mimeType: 'text/html;profile=mcp-app',
      _meta: { ui: { prefersBorder: false } },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource: ${request.params.uri}`);
  }
  const htmlPath = process.env.MEMORY_VIEWER_HTML || DEFAULT_HTML_PATH;
  const html = readFileSync(htmlPath, 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: { ui: { prefersBorder: false } },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'open_memory_viewer',
      title: 'Memory Viewer',
      description:
        'Open the interactive Memory Viewer dashboard to browse, search, edit, inspect entity graphs, status, persona, and settings for DSH Mneme (plus Magpie Memory & Hindsight).',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional initial search query' },
          scope: {
            type: 'string',
            enum: ['all', 'global', 'project'],
            description: 'Optional initial Magpie scope',
          },
        },
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'Memory Viewer' },
            { type: 'global', title: 'Memory Viewer' },
          ],
        },
      },
    },
    {
      name: 'app_list_mneme',
      title: 'List Mneme Memories',
      description: 'App-only tool to list, filter, sort, or paginate DSH Mneme memories.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          type: { type: 'string' },
          status: { type: 'string' },
          sort: { type: 'string' },
          limit: { type: 'number' },
          offset: { type: 'number' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_save_mneme',
      title: 'Save Mneme Memory',
      description: 'App-only tool to save a new DSH Mneme memory.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          content: { type: 'string' },
          type: { type: 'string' },
          importance: { type: 'number' },
          tags: { type: 'array', items: { type: 'string' } },
          workspaceScope: { type: 'string' },
        },
        required: ['content'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_update_mneme',
      title: 'Update Mneme Memory',
      description: 'App-only tool to update an existing DSH Mneme memory.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          content: { type: 'string' },
          type: { type: 'string' },
          importance: { type: 'number' },
          tags: { type: 'array', items: { type: 'string' } },
          workspaceScope: { type: 'string' },
        },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_delete_mneme',
      title: 'Delete Mneme Memory',
      description: 'App-only tool to delete a DSH Mneme memory.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_pin_mneme',
      title: 'Pin or Unpin Mneme Memory',
      description: 'App-only tool to toggle pin on a DSH Mneme memory.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_export_mneme',
      title: 'Export Mneme Memories',
      description: 'App-only tool to export Mneme memories as JSON or Markdown.',
      inputSchema: {
        type: 'object',
        properties: {
          format: { type: 'string' },
          type: { type: 'string' },
          query: { type: 'string' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_entities',
      title: 'List Mneme Entities',
      description: 'App-only tool to list or search Mneme knowledge graph entities.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_entity_detail',
      title: 'Get Mneme Entity Detail',
      description: 'App-only tool to inspect entity attributes, relations, and linked memories.',
      inputSchema: {
        type: 'object',
        properties: {
          entityId: { type: 'string' },
          name: { type: 'string' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_status',
      title: 'Get Mneme Status & Analytics',
      description: 'App-only tool to fetch full Mneme status metrics, token flow, consolidation, conflicts, and workbench.',
      inputSchema: { type: 'object', properties: {} },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_reclaim_estimate',
      title: 'Estimate Mneme Storage Reclaim',
      description: 'App-only tool to dry-run storage reclaim estimate.',
      inputSchema: {
        type: 'object',
        properties: { olderThanDays: { type: 'number' } },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_reclaim_execute',
      title: 'Execute Mneme Storage Reclaim',
      description: 'App-only tool to execute irreversible storage reclaim.',
      inputSchema: {
        type: 'object',
        properties: {
          olderThanDays: { type: 'number' },
          vacuum: { type: 'boolean' },
          confirm: { type: 'boolean' },
        },
        required: ['confirm'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_resolve_conflict',
      title: 'Resolve Pending Conflict',
      description: 'App-only tool to resolve a frozen conflict item.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          winner: { type: ['string', 'null'] },
          apply: { type: 'boolean' },
        },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_restore_memory',
      title: 'Restore Archived Memory',
      description: 'App-only tool to unarchive a memory item.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_dream_run',
      title: 'Run Mneme Dream Consolidation',
      description: 'App-only tool to trigger Antigravity offline Dream consolidation when DSH NEXT is closed.',
      inputSchema: {
        type: 'object',
        properties: { force: { type: 'boolean' } },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_persona',
      title: 'Get Mneme Persona',
      description: 'App-only tool to read Mneme persona card and profile facts.',
      inputSchema: { type: 'object', properties: {} },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_save_mneme_persona',
      title: 'Save Mneme Persona',
      description: 'App-only tool to update Mneme persona card.',
      inputSchema: {
        type: 'object',
        properties: { persona: { type: 'object' } },
        required: ['persona'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_settings',
      title: 'Get Mneme Settings',
      description: 'App-only tool to read Mneme rules, feature flags, and external API status.',
      inputSchema: { type: 'object', properties: {} },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_save_mneme_rules',
      title: 'Save Mneme Rules',
      description: 'App-only tool to save Mneme injection rules.',
      inputSchema: {
        type: 'object',
        properties: { rules: { type: 'array', items: { type: 'string' } } },
        required: ['rules'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_diaries',
      title: 'List Mneme Diaries',
      description: 'App-only tool to list Mneme diary buckets and entries.',
      inputSchema: { type: 'object', properties: {} },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_diary_entry',
      title: 'Read Mneme Diary Entry',
      description: 'App-only tool to read one Mneme diary markdown entry.',
      inputSchema: {
        type: 'object',
        properties: {
          bucket: { type: 'string' },
          date: { type: 'string' },
        },
        required: ['bucket', 'date'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_diary_run',
      title: 'Run Mneme Diary Compose',
      description: 'App-only tool to generate or append today\'s Mneme diary when DSH NEXT is closed.',
      inputSchema: {
        type: 'object',
        properties: {
          force: { type: 'boolean' },
          agentId: { type: 'string' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_affective',
      title: 'List Mneme Affective Contexts',
      description: 'App-only tool to list aggregated Mneme affective context edges.',
      inputSchema: {
        type: 'object',
        properties: {
          person: { type: 'string' },
          emotion: { type: 'string' },
          archived: { type: 'boolean' },
          limit: { type: 'number' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_affective_apply',
      title: 'Apply Mneme Affective Action',
      description: 'App-only tool to rename, archive, restore, promote, or demote affective edges.',
      inputSchema: {
        type: 'object',
        properties: {
          op: { type: 'string' },
          edgeIds: { type: 'array', items: { type: 'string' } },
          emotion: { type: 'string' },
        },
        required: ['op', 'edgeIds'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_mneme_affective_journal',
      title: 'List Mneme Affective Journal',
      description: 'App-only tool to list recent affective manual modification journal entries.',
      inputSchema: {
        type: 'object',
        properties: { limit: { type: 'number' } },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_list_magpie',
      title: 'List Magpie Memories',
      description: 'App-only tool to list or search Magpie memories.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          scope: { type: 'string' },
          kind: { type: 'string' },
          limit: { type: 'number' },
        },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_save_magpie',
      title: 'Save Magpie Memory',
      description: 'App-only tool to save a new Magpie memory.',
      inputSchema: {
        type: 'object',
        properties: {
          content: { type: 'string' },
          kind: { type: 'string' },
          scope: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          why: { type: 'string' },
        },
        required: ['content'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_forget_magpie',
      title: 'Forget Magpie Memory',
      description: 'App-only tool to delete a Magpie memory by ID.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_list_hindsight',
      title: 'List Hindsight Banks and Pages',
      description: 'App-only tool to query local Hindsight daemon banks and pages.',
      inputSchema: {
        type: 'object',
        properties: { bankId: { type: 'string' } },
      },
      _meta: { ui: { visibility: ['app'] } },
    },
    {
      name: 'app_read_hindsight_page',
      title: 'Read Hindsight Page',
      description: 'App-only tool to read a Hindsight mental-model page.',
      inputSchema: {
        type: 'object',
        properties: {
          bankId: { type: 'string' },
          pageId: { type: 'string' },
        },
        required: ['bankId', 'pageId'],
      },
      _meta: { ui: { visibility: ['app'] } },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  if (name === 'open_memory_viewer') {
    const mneme = listMneme({ query: args.query, limit: 50 });
    const [magpie, hindsight] = await Promise.all([
      listMagpie({ query: args.query, scope: args.scope || 'all', limit: 50 }),
      listHindsight({}),
    ]);
    const summary = `Mneme: ${mneme.total} item(s). Magpie: ${magpie.items.length} item(s). Hindsight: ${
      hindsight.online ? `${hindsight.banks.length} bank(s)` : 'offline'
    }.`;
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: { mneme, magpie, hindsight },
    };
  }

  if (name === 'app_list_mneme') {
    const mneme = listMneme(args);
    return { content: [{ type: 'text', text: `Found ${mneme.total} Mneme memories.` }], structuredContent: mneme };
  }
  if (name === 'app_save_mneme') {
    const result = await saveMneme(args);
    return { content: [{ type: 'text', text: result.message || 'Saved' }], structuredContent: result };
  }
  if (name === 'app_update_mneme') {
    const result = await updateMneme(args);
    return { content: [{ type: 'text', text: result.message || 'Updated' }], structuredContent: result };
  }
  if (name === 'app_delete_mneme') {
    const result = await deleteMneme(args);
    return { content: [{ type: 'text', text: result.message || 'Deleted' }], structuredContent: result };
  }
  if (name === 'app_pin_mneme') {
    const result = togglePinMneme(args);
    return { content: [{ type: 'text', text: result.ok ? 'Toggled pin' : result.error }], structuredContent: result };
  }
  if (name === 'app_export_mneme') {
    const result = exportMneme(args);
    return { content: [{ type: 'text', text: result.ok ? `Exported ${result.count}` : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_entities') {
    const result = listMnemeEntities(args);
    return { content: [{ type: 'text', text: `Loaded ${result.items.length} entities` }], structuredContent: result };
  }
  if (name === 'app_mneme_entity_detail') {
    const result = getMnemeEntityDetail(args);
    return { content: [{ type: 'text', text: result.ok ? result.entity.name : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_status') {
    const result = getMnemeStatus();
    return { content: [{ type: 'text', text: result.ok ? 'Loaded Mneme status' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_reclaim_estimate') {
    const result = estimateMnemeReclaim(args);
    return { content: [{ type: 'text', text: result.ok ? 'Estimated reclaim' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_reclaim_execute') {
    const result = runMnemeReclaim(args);
    return { content: [{ type: 'text', text: result.ok ? 'Reclaim completed' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_resolve_conflict') {
    const result = resolveMnemeConflict(args);
    return { content: [{ type: 'text', text: result.ok ? 'Conflict resolved' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_restore_memory') {
    const result = restoreMnemeMemory(args);
    return { content: [{ type: 'text', text: result.ok ? 'Memory restored' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_dream_run') {
    const result = await runDreamTakeover({
      trigger: 'manual',
      force: args?.force !== false,
      logger: {
        info: (msg) => console.error(msg),
        warn: (msg) => console.error(msg),
        error: (msg) => console.error(msg),
      },
    });
    return {
      content: [{ type: 'text', text: result.message || (result.ok ? 'Dream completed' : result.error || 'Skipped') }],
      structuredContent: result,
    };
  }
  if (name === 'app_mneme_persona') {
    const result = getMnemePersona();
    return { content: [{ type: 'text', text: result.ok ? 'Loaded persona' : result.error }], structuredContent: result };
  }
  if (name === 'app_save_mneme_persona') {
    const result = saveMnemePersona(args);
    return { content: [{ type: 'text', text: result.ok ? 'Saved persona' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_settings') {
    const result = getMnemeSettings();
    return { content: [{ type: 'text', text: result.ok ? 'Loaded settings' : result.error }], structuredContent: result };
  }
  if (name === 'app_save_mneme_rules') {
    const result = saveMnemeRules(args);
    return { content: [{ type: 'text', text: result.ok ? 'Saved rules' : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_diaries') {
    const result = getMnemeDiaries();
    return { content: [{ type: 'text', text: result.ok ? `Loaded ${result.buckets.length} diary books` : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_diary_entry') {
    const result = getMnemeDiaryEntry(args);
    return { content: [{ type: 'text', text: result.ok ? `${args.bucket}/${args.date}` : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_diary_run') {
    const result = await runDiaryTakeover({
      trigger: 'manual',
      force: args?.force !== false,
      agentId: typeof args?.agentId === 'string' ? args.agentId : '',
      logger: {
        info: (msg) => console.error(msg),
        warn: (msg) => console.error(msg),
        error: (msg) => console.error(msg),
      },
    });
    return {
      content: [{ type: 'text', text: result.message || (result.ok ? 'Diary composed' : result.error || 'Skipped') }],
      structuredContent: result,
    };
  }
  if (name === 'app_mneme_affective') {
    const result = listMnemeAffective(args);
    return { content: [{ type: 'text', text: result.ok ? `Loaded ${result.items.length} affective groups` : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_affective_apply') {
    const result = applyMnemeAffective(args);
    return { content: [{ type: 'text', text: result.ok ? `Applied ${result.applied}` : result.error }], structuredContent: result };
  }
  if (name === 'app_mneme_affective_journal') {
    const result = listMnemeAffectiveJournal(args);
    return { content: [{ type: 'text', text: result.ok ? `Loaded ${result.items.length} journal rows` : result.error }], structuredContent: result };
  }

  if (name === 'app_list_magpie') {
    const magpie = await listMagpie(args);
    return { content: [{ type: 'text', text: `Found ${magpie.items.length} Magpie memories.` }], structuredContent: magpie };
  }
  if (name === 'app_save_magpie') {
    const result = await saveMagpie(args);
    return { content: [{ type: 'text', text: result.message || 'Saved' }], structuredContent: result };
  }
  if (name === 'app_forget_magpie') {
    const result = await forgetMagpie(args);
    return { content: [{ type: 'text', text: result.message || 'Deleted' }], structuredContent: result };
  }
  if (name === 'app_list_hindsight') {
    const hindsight = await listHindsight(args);
    return { content: [{ type: 'text', text: hindsight.online ? 'Loaded Hindsight' : 'Hindsight offline' }], structuredContent: hindsight };
  }
  if (name === 'app_read_hindsight_page') {
    const page = await readHindsightPage(args);
    return { content: [{ type: 'text', text: page.ok ? page.title : page.error }], structuredContent: page };
  }

  throw new Error(`Unknown tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);

const DREAM_TAKEOVER_INTERVAL_MS = 15 * 60 * 1000;
const dreamTakeoverLogger = {
  info: (msg) => console.error(msg),
  warn: (msg) => console.error(msg),
  error: (msg) => console.error(msg),
};
async function runScheduledDreamTakeover() {
  try {
    const res = await runDreamTakeover({ trigger: 'auto', force: false, logger: dreamTakeoverLogger });
    if (!res?.skipped) {
      console.error(`[memory-viewer] dream takeover tick: ${res?.message || res?.status || 'done'}`);
    }
  } catch (err) {
    console.error(`[memory-viewer] dream takeover error: ${err instanceof Error ? err.message : String(err)}`);
  }
}
const dreamBootTimer = setTimeout(() => {
  void runScheduledDreamTakeover();
}, 45_000);
dreamBootTimer.unref?.();
const dreamIntervalTimer = setInterval(() => {
  void runScheduledDreamTakeover();
}, DREAM_TAKEOVER_INTERVAL_MS);
dreamIntervalTimer.unref?.();

const DIARY_TAKEOVER_INTERVAL_MS = 15 * 60 * 1000;
async function runScheduledDiaryTakeover(trigger = 'auto') {
  try {
    const res = await runDiaryTakeover({ trigger, force: false, logger: dreamTakeoverLogger });
    if (!res?.skipped) {
      console.error(`[memory-viewer] diary takeover (${trigger}): ${res?.message || res?.status || 'done'}`);
    }
  } catch (err) {
    console.error(`[memory-viewer] diary takeover error: ${err instanceof Error ? err.message : String(err)}`);
  }
}
const diaryBootTimer = setTimeout(() => {
  void runScheduledDiaryTakeover('startup');
}, 60_000);
diaryBootTimer.unref?.();
const diaryIntervalTimer = setInterval(() => {
  void runScheduledDiaryTakeover('auto');
}, DIARY_TAKEOVER_INTERVAL_MS);
diaryIntervalTimer.unref?.();

const watchedHtmlPath = process.env.MEMORY_VIEWER_HTML || DEFAULT_HTML_PATH;
let reloadTimer = null;
try {
  watch(watchedHtmlPath, () => {
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      server.notification({
        method: 'notifications/resources/updated',
        params: { uri: APP_URI },
      }).catch(() => {});
      server.notification({
        method: 'notifications/resources/list_changed',
      }).catch(() => {});
    }, 300);
  });
} catch {
  // ignore if watch is unsupported on target path
}
