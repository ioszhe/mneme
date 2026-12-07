import { execFileSync } from 'node:child_process';
import { existsSync, openSync, closeSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { Config } from '../node_modules/@modusensus/dsh-mneme/lib/config.js';
import { createDreamScheduler } from '../node_modules/@modusensus/dsh-mneme/lib/dream.js';
import { createEmbedder } from '../node_modules/@modusensus/dsh-mneme/lib/embedding.js';
import { langOf } from '../node_modules/@modusensus/dsh-mneme/lib/lang.js';
import { isImportedRow } from '../node_modules/@modusensus/dsh-mneme/lib/memory-source.js';
import { createMirror } from '../node_modules/@modusensus/dsh-mneme/lib/mirror.js';
import { isInPeakWindow } from '../node_modules/@modusensus/dsh-mneme/lib/peak-hours.js';
import { createSensitiveScan } from '../node_modules/@modusensus/dsh-mneme/lib/sensitive-scan.js';
import { createService } from '../node_modules/@modusensus/dsh-mneme/lib/service.js';
import { createSettings, FEATURE_FLAG_ROUTE_STRINGS } from '../node_modules/@modusensus/dsh-mneme/lib/settings.js';
import { createStore } from '../node_modules/@modusensus/dsh-mneme/lib/store.js';
import { createVectorIndex } from '../node_modules/@modusensus/dsh-mneme/lib/vector-index.js';
import { createWriteAdmission } from '../node_modules/@modusensus/dsh-mneme/lib/write-admission.js';

const DEFAULT_MODEL = 'group/gemini';
const DEFAULT_PROVIDER = 'magpie';
const DEFAULT_BASE_URL = 'http://127.0.0.1:3425/v1';
const LOCK_STALE_MS = 30 * 60 * 1000;
const AUTO_FAILURE_COOLDOWN_MS = 15 * 60 * 1000;

let activeRunPromise = null;

function resolveMemoryDir() {
  return process.env.MNEME_MEMORY_DIR || resolve(os.homedir(), '.dsh/memory');
}

function resolveDbPath() {
  return resolve(resolveMemoryDir(), 'memory.db');
}

function stateFilePath() {
  return resolve(resolveMemoryDir(), '.dream-takeover-state.json');
}

function lockFilePath() {
  return resolve(resolveMemoryDir(), '.dream-takeover.lock');
}

/**
 * Detect whether the DSH desktop app / host worker is running.
 * Excludes standalone daemon helpers (dsh-mneme-serve, dsh-model, billion-context).
 */
export function isDshHostRunning() {
  try {
    const out = execFileSync('ps', ['-axo', 'pid=,args='], {
      encoding: 'utf8',
      timeout: 2000,
    });
    for (const rawLine of out.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (
        /dsh-mneme-serve|dsh-mneme-mcp|mneme-mcp|mneme-dream-takeover|billion-context|dsh-model|crashpad_handler|Helper|uv\s+run|shim\.py/.test(
          line
        )
      ) {
        continue;
      }
      if (
        line.includes('app.asar/lib/host.js') ||
        /\/Applications\/DSH(?:\s+NEXT)?\.app\/Contents\/MacOS\/DSH(?:\s+NEXT)?(?:\s*$|\s+--)/.test(line)
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function readGatewayConfig() {
  let apiKey =
    process.env.MNEME_DREAM_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.MAGPIE_GATEWAY_KEY ||
    '';
  if (!apiKey) {
    try {
      const envPath = resolve(os.homedir(), '.dsh/.env');
      if (existsSync(envPath)) {
        const raw = readFileSync(envPath, 'utf8');
        const m =
          raw.match(/^MNEME_DREAM_API_KEY=(.*)$/m) ||
          raw.match(/^MAGPIE_GATEWAY_KEY=(.*)$/m);
        if (m) apiKey = m[1].trim().replace(/^['"]|['"]$/g, '');
      }
    } catch {
      // ignore
    }
  }

  let baseURL =
    process.env.MNEME_DREAM_BASE_URL ||
    process.env.OPENAI_BASE_URL ||
    DEFAULT_BASE_URL;
  if (!process.env.MNEME_DREAM_BASE_URL && !process.env.OPENAI_BASE_URL) {
    try {
      const settingsPath = resolve(os.homedir(), '.dsh/settings.yaml');
      if (existsSync(settingsPath)) {
        const raw = readFileSync(settingsPath, 'utf8');
        const block = raw.match(/^\s*magpie:\s*\n([\s\S]*?)(?=^\s{2,4}[a-zA-Z0-9_-]+:\s*$|\Z)/m);
        const urlMatch = (block ? block[1] : raw).match(/^\s*baseURL:\s*(.+)$/m);
        if (urlMatch) {
          baseURL = urlMatch[1].trim().replace(/^['"]|['"]$/g, '');
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    provider: process.env.MNEME_DREAM_PROVIDER || DEFAULT_PROVIDER,
    model: process.env.MNEME_DREAM_MODEL || DEFAULT_MODEL,
    baseURL: baseURL.replace(/\/+$/, ''),
    apiKey,
  };
}

function readTakeoverState() {
  try {
    const p = stateFilePath();
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function writeTakeoverState(data) {
  try {
    writeFileSync(stateFilePath(), JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // best-effort
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock() {
  const lockPath = lockFilePath();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, 'wx');
      writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
      closeSync(fd);
      return () => {
        try {
          unlinkSync(lockPath);
        } catch {
          // ignore
        }
      };
    } catch (err) {
      if (err?.code !== 'EEXIST') return null;
      try {
        const info = JSON.parse(readFileSync(lockPath, 'utf8'));
        const stale = !info?.at || Date.now() - info.at > LOCK_STALE_MS || !isPidAlive(info.pid);
        if (stale) {
          unlinkSync(lockPath);
          continue;
        }
      } catch {
        try {
          unlinkSync(lockPath);
          continue;
        } catch {
          return null;
        }
      }
      return null;
    }
  }
  return null;
}

function mergeDreamConfig(settings, gateway) {
  const rawCfg = Config({});
  const flags = settings.getFeatureFlags?.() ?? {};
  const flatFlags = {};
  const nestedFlags = {};
  for (const [key, value] of Object.entries(flags)) {
    const dot = key.indexOf('.');
    if (dot > 0) {
      const objKey = key.slice(0, dot);
      const subKey = key.slice(dot + 1);
      nestedFlags[objKey] = { ...(nestedFlags[objKey] ?? {}), [subKey]: value };
    } else {
      if (value === '' && FEATURE_FLAG_ROUTE_STRINGS.includes(key)) continue;
      flatFlags[key] = value;
    }
  }
  const cfg = { ...rawCfg, ...flatFlags };
  for (const [objKey, sub] of Object.entries(nestedFlags)) {
    cfg[objKey] = { ...(cfg[objKey] ?? {}), ...sub };
  }
  cfg.autoDream = true;
  cfg.dreamProvider = gateway.provider;
  cfg.dreamModel = gateway.model;
  if (!Number.isFinite(cfg.dreamMaxTokens) || cfg.dreamMaxTokens < 4096) {
    cfg.dreamMaxTokens = 8192;
  }
  return cfg;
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

function flattenContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n');
  }
  return String(content ?? '');
}

function createMagpieLlmAdapter(gateway) {
  return {
    async resolveModelInfo(_provider, model) {
      const m = String(model || gateway.model || '');
      if (m.includes('gemini') || m.includes('glm-5')) {
        return {
          reasoning: {
            defaultEffort: 'medium',
            efforts: [{ id: 'low' }, { id: 'medium' }, { id: 'high' }],
          },
        };
      }
      return null;
    },
    async *stream(options) {
      if (!gateway.apiKey) {
        yield {
          type: 'finish',
          reason: {
            kind: 'error',
            failure: { code: 'NO_API_KEY', message: 'Dream API key not found (MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY / ~/.dsh/.env)' },
          },
        };
        return;
      }

      const body = {
        model: options.model || gateway.model,
        messages: (options.messages || []).map((msg) => ({
          role: msg.role,
          content: flattenContent(msg.content),
        })),
        max_tokens: options.maxTokens ?? 4096,
        stream: true,
        stream_options: { include_usage: true },
      };
      if (options.reasoningEffort) {
        body.reasoning_effort = options.reasoningEffort;
      }

      let res;
      try {
        res = await fetch(`${gateway.baseURL}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${gateway.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(120_000),
        });
      } catch (err) {
        yield {
          type: 'finish',
          reason: {
            kind: 'error',
            failure: { code: 'NETWORK_ERROR', message: err instanceof Error ? err.message : String(err) },
          },
        };
        return;
      }

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        yield {
          type: 'finish',
          reason: {
            kind: 'error',
            failure: { code: `HTTP_${res.status}`, message: errText.slice(0, 400) || res.statusText },
          },
        };
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamError = null;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            let chunk;
            try {
              chunk = JSON.parse(payload);
            } catch {
              continue;
            }
            if (chunk.error) {
              streamError = {
                code: String(chunk.error.code || chunk.error.type || 'STREAM_ERROR'),
                message: String(chunk.error.message || JSON.stringify(chunk.error)),
              };
              break;
            }
            const choice = Array.isArray(chunk.choices) ? chunk.choices[0] : null;
            const deltaText = choice?.delta?.content ?? choice?.message?.content;
            if (typeof deltaText === 'string' && deltaText.length > 0) {
              yield { type: 'text-delta', text: deltaText };
            }
            if (chunk.usage) {
              yield {
                type: 'usage',
                usage: {
                  input_tokens: chunk.usage.prompt_tokens ?? chunk.usage.input_tokens ?? 0,
                  output_tokens: chunk.usage.completion_tokens ?? chunk.usage.output_tokens ?? 0,
                },
              };
            }
          }
          if (streamError) break;
        }
      } catch (err) {
        streamError = {
          code: 'STREAM_READ_ERROR',
          message: err instanceof Error ? err.message : String(err),
        };
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore
        }
      }

      if (streamError) {
        yield { type: 'finish', reason: { kind: 'error', failure: streamError } };
      } else {
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
    },
  };
}

/**
 * Inspect whether Antigravity takeover is eligible right now (read-only).
 */
export function inspectDreamTakeoverState() {
  const gateway = readGatewayConfig();
  const dshRunning = isDshHostRunning();
  const lastTakeover = readTakeoverState();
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
    const cfg = mergeDreamConfig(settings, gateway);
    const mirror = createMirror(resolveMemoryDir(), langOf(cfg));
    const service = createService({ store, mirror, config: cfg });
    const stats = computeActiveSnapshotStats(service, store, cfg);
    return {
      ok: true,
      dshRunning,
      running: Boolean(activeRunPromise),
      gatewayConfigured: Boolean(gateway.apiKey),
      model: `${gateway.provider}/${gateway.model}`,
      baseURL: gateway.baseURL,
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
    if (!gateway.apiKey) {
      return {
        ok: false,
        skipped: false,
        reason: 'no-api-key',
        model: `${gateway.provider}/${gateway.model}`,
        error: '未找到做梦模型密钥（MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY 与 ~/.dsh/.env 均为空）。',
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

    const releaseLock = acquireLock();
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
      const cfg = mergeDreamConfig(settings, gateway);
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
            model: `${gateway.provider}/${gateway.model}`,
            message: '距离上次巩固时间过短，等待下次巡检。',
          };
        }
        if (cfg.dreamPeakHours && isInPeakWindow(new Date(), cfg.dreamPeakHours)) {
          return {
            ok: true,
            skipped: true,
            reason: 'peak-hours',
            model: `${gateway.provider}/${gateway.model}`,
            message: '当前处于错峰屏蔽时段，跳过自动巩固。',
          };
        }
        if (!stats.thresholdMet) {
          return {
            ok: true,
            skipped: true,
            reason: 'below-threshold',
            model: `${gateway.provider}/${gateway.model}`,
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
        llm: createMagpieLlmAdapter(gateway),
        agentDefaultModel: {
          currentSelection: () => ({ provider: gateway.provider, model: gateway.model }),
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
        model: `${gateway.provider}/${gateway.model}`,
        durationMs,
        finishedAt: new Date().toISOString(),
        error: res?.error || null,
        failure: res?.failure || null,
        message: res?.ok
          ? `做梦巩固完成：状态 ${res.status || 'ok'}，应用 ${res.applied ?? 0} 条决策${res.frozen ? `，冻结冲突 ${res.frozen} 对` : ''}${res.summary ? '，已更新全库摘要' : ''}。`
          : `做梦巩固未成功：${res?.failure || res?.error || '未知错误'}`,
      };
      writeTakeoverState(summary);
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
      writeTakeoverState(failSummary);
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
