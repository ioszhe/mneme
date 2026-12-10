import { execFileSync } from 'node:child_process';
import { existsSync, openSync, closeSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { Config } from '../node_modules/@modusensus/dsh-mneme/lib/config.js';
import { FEATURE_FLAG_ROUTE_STRINGS } from '../node_modules/@modusensus/dsh-mneme/lib/settings.js';

export const DEFAULT_MODEL = 'group/gemini';
export const DEFAULT_PROVIDER = 'magpie';
export const DEFAULT_BASE_URL = 'http://127.0.0.1:3425/v1';
export const LOCK_STALE_MS = 30 * 60 * 1000;

export function resolveMemoryDir() {
  return process.env.MNEME_MEMORY_DIR || resolve(os.homedir(), '.dsh/memory');
}

export function resolveDbPath() {
  return resolve(resolveMemoryDir(), 'memory.db');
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
        /dsh-mneme-serve|dsh-mneme-mcp|mneme-mcp|mneme-dream-takeover|mneme-diary-takeover|billion-context|dsh-model|crashpad_handler|Helper|uv\s+run|shim\.py/.test(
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

export function readGatewayConfig({ preferredProvider = '', preferredModel = '' } = {}) {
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
    provider: process.env.MNEME_DREAM_PROVIDER || preferredProvider || DEFAULT_PROVIDER,
    model: process.env.MNEME_DREAM_MODEL || preferredModel || DEFAULT_MODEL,
    baseURL: baseURL.replace(/\/+$/, ''),
    apiKey,
  };
}

export function readJsonState(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function writeJsonState(filePath, data) {
  try {
    writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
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

export function acquireFileLock(lockPath) {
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

export function mergeMnemeConfig(settings, gateway) {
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

export function createMagpieLlmAdapter(gateway) {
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
            failure: { code: 'NO_API_KEY', message: 'API key not found (MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY / ~/.dsh/.env)' },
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
