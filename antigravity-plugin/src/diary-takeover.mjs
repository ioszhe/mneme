import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createDiaryComposer, diaryAgentDir, diaryFilePath, localDateString } from '../node_modules/@modusensus/dsh-mneme/lib/diary/index.js';
import { langOf } from '../node_modules/@modusensus/dsh-mneme/lib/lang.js';
import { createMirror } from '../node_modules/@modusensus/dsh-mneme/lib/mirror.js';
import { createService } from '../node_modules/@modusensus/dsh-mneme/lib/service.js';
import { createSettings } from '../node_modules/@modusensus/dsh-mneme/lib/settings.js';
import { createStore } from '../node_modules/@modusensus/dsh-mneme/lib/store.js';
import {
  acquireFileLock,
  createMagpieLlmAdapter,
  isDshHostRunning,
  mergeMnemeConfig,
  readGatewayConfig,
  readJsonState,
  resolveDbPath,
  resolveMemoryDir,
  writeJsonState,
} from './takeover-common.mjs';

const DEFAULT_AGENT_ID = 'standard';

let activeRunPromise = null;

function stateFilePath() {
  return resolve(resolveMemoryDir(), '.diary-takeover-state.json');
}

function lockFilePath() {
  return resolve(resolveMemoryDir(), '.diary-takeover.lock');
}

function resolvePrimaryAgent(composer, requestedAgentId) {
  const req = typeof requestedAgentId === 'string' ? requestedAgentId.trim() : '';
  if (req) {
    return req.startsWith('agents/') ? req.slice('agents/'.length) : req;
  }
  const known = typeof composer?.knownAgents === 'function' ? composer.knownAgents() : [];
  if (known.includes(DEFAULT_AGENT_ID)) return DEFAULT_AGENT_ID;
  return known[0] || DEFAULT_AGENT_ID;
}

/**
 * Query memories created/occurred today from non-session MCP/manual sources
 * (e.g. Antigravity memory_save -> source='manual') so standalone diary compose
 * does not miss them when store.diaryMaterial only scans session:% rows.
 */
function queryExternalDiaryMaterial(db, { dayStart, dayEnd, excludeTypes = [], limit = 400, bandLo, bandHi, offsetMinutes }) {
  const typeFilter =
    Array.isArray(excludeTypes) && excludeTypes.length
      ? ` AND type NOT IN (${excludeTypes.map(() => '?').join(', ')})`
      : '';
  const offMin = Number(offsetMinutes) || 0;
  const offsetSql = `${offMin < 0 ? '-' : '+'}${Math.abs(offMin)} minutes`;
  const where = `WHERE datetime(ts_utc, '${offsetSql}') >= ? AND datetime(ts_utc, '${offsetSql}') < ?`;
  const cte = `
    WITH src AS (
      SELECT type, title, content, created_at, occurred_at,
        CASE WHEN CAST(round((julianday(occurred_at) - julianday(created_at)) * 1440) AS INTEGER)
                  BETWEEN ? AND ?
             THEN datetime(substr(occurred_at, 1, 19), '${offsetSql}')
             ELSE COALESCE(substr(occurred_at, 1, 19), substr(created_at, 1, 19))
        END AS ts_utc
      FROM memories
      WHERE forgotten = 0 AND archived = 0${typeFilter}
        AND source IN ('manual', 'mcp', 'antigravity')
    )`;
  const params = [
    Number(bandLo) || 0,
    Number(bandHi) || 0,
    ...(Array.isArray(excludeTypes) ? excludeTypes : []),
    String(dayStart ?? ''),
    String(dayEnd ?? ''),
  ];
  const cap = Number.isFinite(limit) ? Math.max(1, Math.trunc(limit)) : 400;
  const total = db.prepare(`${cte} SELECT COUNT(*) AS n FROM src ${where}`).get(...params).n;
  const rows = db
    .prepare(
      `${cte} SELECT type, title, content, datetime(ts_utc, '${offsetSql}') AS local_ts
       FROM src ${where} ORDER BY ts_utc ASC LIMIT ?`
    )
    .all(...params, cap);
  return {
    rows: rows.map((r) => ({ type: r.type, title: r.title, content: r.content, localTs: r.local_ts })),
    total: Number(total) || 0,
  };
}

function wrapDiaryService(service, db, includeExternalMaterial) {
  if (!includeExternalMaterial) return service;
  return {
    ...service,
    diaryMaterial(params) {
      const base =
        typeof service.diaryMaterial === 'function'
          ? service.diaryMaterial(params)
          : { rows: [], total: 0 };
      const external = queryExternalDiaryMaterial(db, params);
      if (!external.rows.length) return base;

      const cap = Number.isFinite(params?.limit) ? Math.max(1, Math.trunc(params.limit)) : 400;
      const merged = [...(base.rows || []), ...external.rows].sort((a, b) =>
        a.localTs < b.localTs ? -1 : a.localTs > b.localTs ? 1 : 0
      );
      return {
        rows: merged.slice(0, cap),
        total: (Number(base.total) || 0) + external.total,
      };
    },
  };
}

export function inspectDiaryTakeoverState({ agentId = DEFAULT_AGENT_ID } = {}) {
  const gateway = readGatewayConfig();
  const dshRunning = isDshHostRunning();
  const lastTakeover = readJsonState(stateFilePath());
  const dbPath = resolveDbPath();
  const memoryDir = resolveMemoryDir();
  const today = localDateString(new Date());

  if (!existsSync(dbPath)) {
    return {
      ok: false,
      diaryEnabled: false,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(gateway.apiKey),
      model: `${gateway.provider}/${gateway.model}`,
      targetAgent: agentId,
      today,
      todayWritten: false,
      lastTakeover,
      error: 'Mneme database not found',
    };
  }

  let store;
  try {
    store = createStore(dbPath);
    const settings = createSettings(store.db);
    const flags = settings.getFeatureFlags?.() ?? {};
    const effectiveGateway = readGatewayConfig({
      preferredProvider: flags.dreamProvider || '',
      preferredModel: flags.dreamModel || '',
    });
    const cfg = mergeMnemeConfig(settings, effectiveGateway);
    const targetDir = diaryAgentDir({ memoryDir, agentId, configured: cfg.diaryDir });
    const todayPath = targetDir ? diaryFilePath(targetDir, today) : null;
    const todayWritten = Boolean(todayPath && existsSync(todayPath));

    return {
      ok: true,
      diaryEnabled: cfg.diaryEnabled === true,
      diaryWriteEveryMinutes: Number(cfg.diaryWriteEveryMinutes) || 0,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(effectiveGateway.apiKey),
      model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
      targetAgent: agentId,
      today,
      todayWritten,
      lastTakeover,
    };
  } catch (err) {
    return {
      ok: false,
      diaryEnabled: false,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(gateway.apiKey),
      model: `${gateway.provider}/${gateway.model}`,
      targetAgent: agentId,
      today,
      todayWritten: false,
      lastTakeover,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    try {
      store?.close();
    } catch {
      // ignore
    }
  }
}

/**
 * Generate today's Mneme diary from Antigravity when DSH NEXT is closed.
 */
export async function runDiaryTakeover({
  trigger = 'auto',
  force = false,
  agentId = '',
  logger = console,
  checkDshHost = isDshHostRunning,
} = {}) {
  if (activeRunPromise) {
    return {
      ok: false,
      skipped: true,
      reason: 'already-running',
      message: '日记生成正在进行中，请稍候。',
    };
  }

  const runTask = async () => {
    const gateway = readGatewayConfig();
    const dshRunning = checkDshHost();
    if (dshRunning) {
      return {
        ok: false,
        skipped: true,
        reason: 'dsh-running',
        dshRunning: true,
        model: `${gateway.provider}/${gateway.model}`,
        message: '检测到 DSH NEXT 正在运行，日记由 DSH 宿主统一托管，避免双写冲突。',
      };
    }

    const dbPath = resolveDbPath();
    if (!existsSync(dbPath)) {
      return {
        ok: false,
        skipped: false,
        reason: 'no-db',
        error: `未找到 Mneme 数据库：${dbPath}`,
      };
    }

    const releaseLock = acquireFileLock(lockFilePath());
    if (!releaseLock) {
      return {
        ok: false,
        skipped: true,
        reason: 'locked',
        message: '已有另一条日记生成进程持有锁，跳过本轮避免并发冲突。',
      };
    }

    const startedAt = Date.now();
    let store = null;
    try {
      const memoryDir = resolveMemoryDir();
      store = createStore(dbPath);
      const settings = createSettings(store.db);
      const flags = settings.getFeatureFlags?.() ?? {};
      const effectiveGateway = readGatewayConfig({
        preferredProvider: flags.dreamProvider || '',
        preferredModel: flags.dreamModel || '',
      });
      const cfg = mergeMnemeConfig(settings, effectiveGateway);

      if (trigger === 'auto' && !force && cfg.diaryEnabled !== true) {
        return {
          ok: true,
          skipped: true,
          reason: 'diary-disabled',
          model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
          message: '日记开关（diaryEnabled）未开启，跳过自动生成。',
        };
      }

      if (!effectiveGateway.apiKey) {
        return {
          ok: false,
          skipped: false,
          reason: 'no-api-key',
          model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
          error: '未找到日记生成模型密钥（MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY 与 ~/.dsh/.env 均为空）。',
        };
      }

      const mirror = createMirror(memoryDir, langOf(cfg));
      const service = createService({ store, mirror, config: cfg, logger });
      const ctx = {
        logger,
        llm: createMagpieLlmAdapter(effectiveGateway),
        agentDefaultModel: {
          currentSelection: () => ({ provider: effectiveGateway.provider, model: effectiveGateway.model }),
        },
      };

      const targetAgent = resolvePrimaryAgent({
        knownAgents: () =>
          createDiaryComposer({ ctx, config: cfg, logger, service, settings, memoryDir }).knownAgents(),
      }, agentId);

      // Only merge manual/mcp/antigravity memories into the primary agent (or explicitly requested agent)
      // so legacy bot buckets do not duplicate the same standalone notes.
      const includeExternal = !agentId || targetAgent === DEFAULT_AGENT_ID;
      const diaryService = wrapDiaryService(service, store.db, includeExternal);
      const composer = createDiaryComposer({
        ctx,
        config: cfg,
        logger,
        service: diaryService,
        settings,
        memoryDir,
      });

      const composeTrigger = trigger === 'manual' ? 'manual' : trigger === 'startup' ? 'startup' : 'rollover';
      const res = await composer.compose({
        trigger: composeTrigger,
        agentMode: true,
        agentId: targetAgent,
      });

      const durationMs = Date.now() - startedAt;
      const summary = {
        ok: Boolean(res?.ok),
        skipped: res?.status === 'skipped',
        status: res?.status || (res?.ok ? 'written' : 'failed'),
        reason: res?.reason || null,
        mode: res?.mode || null,
        date: res?.date || localDateString(new Date()),
        agentId: targetAgent,
        items: res?.items ?? 0,
        path: res?.path || null,
        trigger,
        model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
        durationMs,
        finishedAt: new Date().toISOString(),
        error: res?.status === 'failed' ? res?.reason || 'compose-failed' : null,
        message:
          res?.status === 'written'
            ? `日记已${res.mode === 'append' ? '补记' : '生成'}（${targetAgent}/${res.date}，使用 ${res.items ?? 0} 条记忆）。`
            : res?.status === 'skipped'
              ? `已跳过写日记（${res.reason}）。`
              : `日记生成失败：${res?.reason || '未知错误'}`,
      };
      if (summary.status !== 'skipped' || trigger === 'manual') {
        writeJsonState(stateFilePath(), summary);
      }
      return summary;
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const failSummary = {
        ok: false,
        skipped: false,
        status: 'failed',
        trigger,
        model: `${gateway.provider}/${gateway.model}`,
        durationMs,
        finishedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
        message: `日记生成异常：${err instanceof Error ? err.message : String(err)}`,
      };
      writeJsonState(stateFilePath(), failSummary);
      return failSummary;
    } finally {
      try {
        store?.close();
      } catch {
        // ignore
      }
      releaseLock();
    }
  };

  activeRunPromise = runTask().finally(() => {
    activeRunPromise = null;
  });
  return activeRunPromise;
}
