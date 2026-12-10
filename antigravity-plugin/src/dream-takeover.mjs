import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createDreamScheduler } from '../node_modules/@modusensus/dsh-mneme/lib/dream.js';
import { createEmbedder } from '../node_modules/@modusensus/dsh-mneme/lib/embedding.js';
import { langOf } from '../node_modules/@modusensus/dsh-mneme/lib/lang.js';
import { isImportedRow } from '../node_modules/@modusensus/dsh-mneme/lib/memory-source.js';
import { createMirror } from '../node_modules/@modusensus/dsh-mneme/lib/mirror.js';
import { isInPeakWindow } from '../node_modules/@modusensus/dsh-mneme/lib/peak-hours.js';
import { createSensitiveScan } from '../node_modules/@modusensus/dsh-mneme/lib/sensitive-scan.js';
import { createService } from '../node_modules/@modusensus/dsh-mneme/lib/service.js';
import { createSettings } from '../node_modules/@modusensus/dsh-mneme/lib/settings.js';
import { createStore } from '../node_modules/@modusensus/dsh-mneme/lib/store.js';
import { createVectorIndex } from '../node_modules/@modusensus/dsh-mneme/lib/vector-index.js';
import { createWriteAdmission } from '../node_modules/@modusensus/dsh-mneme/lib/write-admission.js';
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

export { isDshHostRunning };

const AUTO_FAILURE_COOLDOWN_MS = 15 * 60 * 1000;

let activeRunPromise = null;

function stateFilePath() {
  return resolve(resolveMemoryDir(), '.dream-takeover-state.json');
}

function lockFilePath() {
  return resolve(resolveMemoryDir(), '.dream-takeover.lock');
}

function computeActiveSnapshotStats(service, store, cfg) {
  const active = service.filterPaused(
    service
      .all()
      .filter((m) => !isImportedRow(m) && !m.archived && m.type !== 'summary' && m.type !== 'document')
  );
  const count = active.length;
  const chars = active.reduce((sum, m) => sum + (m.title?.length ?? 0) + (m.content?.length ?? 0), 0);

  const baselineRaw = store.lastDreamBaseline('auto') ?? { count: 0, chars: 0 };
  const baselineCount = Math.min(baselineRaw.count ?? 0, count);
  const baselineChars = Math.min(baselineRaw.chars ?? 0, chars);
  const deltaCount = Math.max(0, count - baselineCount);
  const deltaChars = Math.max(0, chars - baselineChars);
  const thresholdCount = cfg.dreamThresholdCount ?? 10;
  const thresholdChars = cfg.dreamThresholdChars ?? 5000;
  const thresholdMet =
    (count >= thresholdCount || chars >= thresholdChars) &&
    (deltaCount >= thresholdCount || deltaChars >= thresholdChars);

  return {
    count,
    chars,
    baselineCount,
    baselineChars,
    deltaCount,
    deltaChars,
    thresholdCount,
    thresholdChars,
    thresholdMet,
    lastRunAt: store.lastDreamRunAt('auto') || 0,
  };
}

/**
 * Inspect whether Antigravity takeover is eligible right now (read-only).
 */
export function inspectDreamTakeoverState() {
  const gateway = readGatewayConfig();
  const dshRunning = isDshHostRunning();
  const lastTakeover = readJsonState(stateFilePath());
  const dbPath = resolveDbPath();

  if (!existsSync(dbPath)) {
    return {
      ok: false,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(gateway.apiKey),
      model: `${gateway.provider}/${gateway.model}`,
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
    const mirror = createMirror(resolveMemoryDir(), langOf(cfg));
    const service = createService({ store, mirror, config: cfg });
    const stats = computeActiveSnapshotStats(service, store, cfg);
    return {
      ok: true,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(effectiveGateway.apiKey),
      model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
      baseURL: effectiveGateway.baseURL,
      ...stats,
      lastRunAtIso: stats.lastRunAt ? new Date(stats.lastRunAt).toISOString() : null,
      lastTakeover,
    };
  } catch (err) {
    return {
      ok: false,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(gateway.apiKey),
      model: `${gateway.provider}/${gateway.model}`,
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
 * Run Mneme Dream consolidation from Antigravity ONLY when DSH NEXT is closed.
 */
export async function runDreamTakeover({ trigger = 'auto', force = false, logger = console, checkDshHost = isDshHostRunning } = {}) {
  if (activeRunPromise) {
    return {
      ok: false,
      skipped: true,
      reason: 'already-running',
      message: 'Antigravity 做梦巩固正在进行中，请稍候。',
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
        message: '检测到 DSH NEXT 正在运行，做梦由 DSH 宿主统一托管，避免双写冲突。',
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
        message: '已有另一条做梦进程持有锁，跳过本轮避免并发冲突。',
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
      if (!effectiveGateway.apiKey) {
        return {
          ok: false,
          skipped: false,
          reason: 'no-api-key',
          model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
          error: '未找到做梦模型密钥（MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY 与 ~/.dsh/.env 均为空）。',
        };
      }

      const cfg = mergeMnemeConfig(settings, effectiveGateway);
      const mirror = createMirror(memoryDir, langOf(cfg));
      const writeAdmission = createWriteAdmission({
        store,
        config: cfg,
        logger,
        sensitiveScan: createSensitiveScan({ config: cfg }),
      });
      const service = createService({ store, mirror, config: cfg, logger, writeAdmission });
      service.recoverMirror();

      const vectorIndex = createVectorIndex({ store, logger });
      service.setVectorIndex(vectorIndex);
      let embedder = createEmbedder({ store, settings, logger, vectorIndex });
      if (embedder?.configured !== true) {
        embedder = null;
      } else {
        service.setEmbedder(embedder);
      }

      const stats = computeActiveSnapshotStats(service, store, cfg);
      if (trigger === 'auto' && !force) {
        const minIntervalMs = Math.max(
          AUTO_FAILURE_COOLDOWN_MS,
          (cfg.dreamMinIntervalMinutes ?? 0) * 60_000
        );
        if (stats.lastRunAt && Date.now() - stats.lastRunAt < minIntervalMs) {
          return {
            ok: true,
            skipped: true,
            reason: 'cooldown',
            model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
            message: '距离上次巩固时间过短，等待下次巡检。',
          };
        }
        if (cfg.dreamPeakHours && isInPeakWindow(new Date(), cfg.dreamPeakHours)) {
          return {
            ok: true,
            skipped: true,
            reason: 'peak-hours',
            model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
            message: '当前处于错峰屏蔽时段，跳过自动巩固。',
          };
        }
        if (!stats.thresholdMet) {
          return {
            ok: true,
            skipped: true,
            reason: 'below-threshold',
            model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
            deltaCount: stats.deltaCount,
            deltaChars: stats.deltaChars,
            thresholdCount: stats.thresholdCount,
            thresholdChars: stats.thresholdChars,
            message: `新增未达阈值（当前 +${stats.deltaCount}/${stats.thresholdCount} 条，+${stats.deltaChars}/${stats.thresholdChars} 字）。`,
          };
        }
      }

      const ctx = {
        logger,
        llm: createMagpieLlmAdapter(effectiveGateway),
        agentDefaultModel: {
          currentSelection: () => ({ provider: effectiveGateway.provider, model: effectiveGateway.model }),
        },
      };

      const dream = createDreamScheduler({
        thresholdCount: stats.thresholdCount,
        thresholdChars: stats.thresholdChars,
        delayMs: 0,
        minIntervalMs: 0,
        logger,
        semantic: { embedder, vectorIndex },
      });

      const res = await dream.runDream(ctx, service, cfg);
      const durationMs = Date.now() - startedAt;
      const summary = {
        ok: Boolean(res?.ok),
        skipped: Boolean(res?.skipped),
        trigger,
        runId: res?.runId || null,
        status: res?.status || (res?.ok ? 'ok' : 'failed'),
        applied: res?.applied ?? 0,
        conflicts: Array.isArray(res?.conflicts) ? res.conflicts.length : 0,
        failures: Array.isArray(res?.failures) ? res.failures.length : 0,
        frozen: res?.frozen ?? 0,
        summaryStored: Boolean(res?.summary),
        narratives: res?.narratives ?? 0,
        model: `${effectiveGateway.provider}/${effectiveGateway.model}`,
        durationMs,
        finishedAt: new Date().toISOString(),
        error: res?.error || null,
        failure: res?.failure || null,
        message: res?.ok
          ? `做梦巩固完成：状态 ${res.status || 'ok'}，应用 ${res.applied ?? 0} 条决策${res.frozen ? `，冻结冲突 ${res.frozen} 对` : ''}${res.summary ? '，已更新全库摘要' : ''}。`
          : `做梦巩固未成功：${res?.failure || res?.error || '未知错误'}`,
      };
      writeJsonState(stateFilePath(), summary);
      return summary;
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const failSummary = {
        ok: false,
        skipped: false,
        trigger,
        status: 'failed',
        model: `${gateway.provider}/${gateway.model}`,
        durationMs,
        finishedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
        message: `做梦执行异常：${err instanceof Error ? err.message : String(err)}`,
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
