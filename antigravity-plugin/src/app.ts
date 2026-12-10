import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface MnemeItem {
  id: string;
  type: string;
  title: string;
  content: string;
  tags: string[];
  importance: number;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt?: string;
  workspaceScope?: string;
  agentScope?: string;
  source?: string;
  archived?: boolean;
  pinned?: boolean;
}

interface MnemeState {
  ok: boolean;
  total: number;
  activeTotal?: number;
  archivedTotal?: number;
  pinnedTotal?: number;
  offset?: number;
  limit?: number;
  types: Array<{ type: string; count: number }>;
  items: MnemeItem[];
  error?: string;
}

interface EntitySummary {
  id: string;
  name: string;
  type: string;
  firstSeen: string;
  lastSeen: string;
  mentionCount: number;
  relationCount: number;
}

interface EntityDetail {
  ok: boolean;
  entity?: EntitySummary;
  attrs?: Array<{ key: string; value: string; confidence: number; memoryId: string }>;
  relations?: Array<{
    id: string;
    fromId: string;
    fromName: string;
    fromType: string;
    toId: string;
    toName: string;
    toType: string;
    type: string;
    weight: number;
    direction: 'in' | 'out';
    memoryId: string;
  }>;
  memories?: Array<{ id: string; type: string; title: string; content: string; importance: number; updatedAt: string }>;
  error?: string;
}

interface ConflictSideData {
  id: string;
  missing?: boolean;
  title?: string;
  type?: string;
  importance?: number | null;
  content?: string;
  created_at?: string | null;
  updated_at?: string | null;
}

interface MnemeStatus {
  ok: boolean;
  counts?: {
    total: number;
    active: number;
    archived: number;
    forgotten: number;
    pinned: number;
    entities: number;
    relations: number;
    attrs: number;
    dreamCount: number;
    conflictCount: number;
  };
  dbSizeMb?: number;
  byType?: Array<{ type: string; count: number }>;
  entitiesBreakdown?: {
    total: number;
    sampled: number;
    byType: Array<{ type: string; count: number }>;
  };
  token7d?: {
    days: number;
    total_calls: number;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    total_cost_usd: number;
    by_operation: Array<{ operation: string; count: number; total_tokens: number }>;
    by_day: Array<{ day: string; count: number; total_tokens: number }>;
  };
  heat56d?: {
    days: number;
    by_day: Array<{ day: string; count: number; total_tokens: number }>;
  };
  consolidation56d?: {
    days: number;
    by_day: Array<{ day: string; added: number; merged: number; archived: number }>;
  };
  dreamStatus?: {
    lastRun?: { createdAt: string; status: string; runType: string; model?: string; error?: string } | null;
    lastConsolidation?: { createdAt: string; status: string; runType: string; model?: string; error?: string } | null;
    pendingConflicts: number;
    skippedReasons?: Array<{ action: string; reason: string; count: number }>;
  };
  dreamTakeover?: {
    ok: boolean;
    dshRunning: boolean;
    running: boolean;
    gatewayConfigured: boolean;
    model: string;
    baseURL?: string;
    count?: number;
    chars?: number;
    baselineCount?: number;
    baselineChars?: number;
    deltaCount?: number;
    deltaChars?: number;
    thresholdCount?: number;
    thresholdChars?: number;
    thresholdMet?: boolean;
    lastRunAtIso?: string | null;
    lastTakeover?: {
      ok: boolean;
      skipped?: boolean;
      trigger?: string;
      status?: string;
      applied?: number;
      conflicts?: number;
      failures?: number;
      frozen?: number;
      summaryStored?: boolean;
      model?: string;
      durationMs?: number;
      finishedAt?: string;
      message?: string;
      error?: string | null;
      failure?: string | null;
    } | null;
    error?: string;
  };
  vector?: {
    embeddedCount: number;
    totalCount: number;
    byModel?: Array<{ model: string; count: number }>;
  };
  mirror?: {
    status: 'ok' | 'degraded' | 'unknown';
    dirty: boolean | null;
    last_error: string | null;
    last_attempt: string | null;
    success_at: string | null;
  };
  capacity?: {
    status: 'ok' | 'warn' | 'unknown';
    file_bytes: number;
    freelist_bytes: number;
    active_rows: number;
    archived_rows: number;
    archived_ratio: number | null;
    checks: Array<{ key: string; status: string; value?: number; threshold?: number; value_bytes?: number; threshold_bytes?: number }>;
  };
  heatDistribution?: {
    hot: number;
    warm: number;
    cold: number;
    sample: number;
  };
  recallStats?: {
    runsScanned: number;
    injectRuns: number;
    injectedCount: number;
    slotFillRate: number | null;
    activeCount: number;
    zombieCount: number;
    exemptCount: number;
    rate: number | null;
    topRecalled: Array<{ id: string; title: string; count: number }>;
    archive: { total: number; perDay: number; compressibleRows: number };
  };
  maintenance?: {
    olderThanDays: number;
    size: { before_bytes: number; freelist_bytes: number; freelist_pages: number };
    planned: { dream_run_inputs: number; archived_embeddings: number; distill_records: number };
  };
  conflictsQueue?: {
    total: number;
    items: Array<{
      id: string;
      reason: string;
      similarity: number | null;
      created_at: string;
      memory_a: ConflictSideData;
      memory_b: ConflictSideData;
    }>;
  };
  conflictLedger?: {
    total: number;
    counts: Record<string, number>;
    items: Array<{ memory_a: string; memory_b: string; tier: string; status: string; first_seen_at: string }>;
  };
  workbench?: {
    feed: Array<{
      id: number;
      timestamp: string;
      triggerSource: string;
      operationType: string;
      status: string;
      totalTokens: number;
      depositedCount: number;
      errorMessage: string;
    }>;
    depositedTotal: number;
    deposited: Array<{ id: string; type: string; title: string; createdAt: string; updatedAt: string }>;
    archivedTotal: number;
    archived: Array<{ id: string; type: string; title: string; createdAt: string; updatedAt: string }>;
  };
  activity56d?: Array<{ day: string; count: number }>;
  dreamRuns?: Array<{
    id: string;
    createdAt: string;
    status: string;
    runType: string;
    inputCount: number;
    applied: boolean;
    model: string;
    error: string;
  }>;
  conflicts?: Array<{
    id: string;
    memoryA: string;
    memoryB: string;
    titleA: string;
    titleB: string;
    reason: string;
    similarity: number | null;
    createdAt: string;
  }>;
  llm7d?: { calls: number; tokens: number; costUsd: number; errors: number };
  error?: string;
}

interface PersonaData {
  name: string;
  personality: string;
  replyStyle: string;
  scenario: string;
  mesExample: string;
  enabled: boolean;
}

interface SettingsData {
  ok: boolean;
  dbPath?: string;
  rules: string[];
  featureFlags: Record<string, unknown>;
  externalApi?: { enabled: boolean; host: string; port: number; hasToken: boolean };
  customCommands?: Array<{ id: string; name: string; description: string }>;
  error?: string;
}

interface DiaryBucketEntry {
  date: string;
  bytes: number;
  mtime: number;
}

interface DiaryBucket {
  key: string;
  project: string;
  projectRoot: string;
  agentId: string;
  persona: string;
  latest: string;
  count: number;
  entries: DiaryBucketEntry[];
}

interface DiaryEntryDetail {
  ok: boolean;
  bucket?: string;
  date?: string;
  meta?: Record<string, string>;
  body?: string;
  raw?: string;
  error?: string;
}

interface DiaryTakeoverState {
  ok?: boolean;
  diaryEnabled?: boolean;
  dshRunning?: boolean;
  running?: boolean;
  gatewayConfigured?: boolean;
  model?: string;
  targetAgent?: string;
  today?: string;
  todayWritten?: boolean;
  lastTakeover?: {
    ok?: boolean;
    skipped?: boolean;
    status?: string;
    reason?: string | null;
    date?: string;
    agentId?: string;
    message?: string;
    error?: string | null;
    finishedAt?: string;
  } | null;
}

interface AffectiveGroup {
  k: string;
  person: string | null;
  personId: string;
  target: string | null;
  targetId: string;
  emotion: string;
  attribution: 'trait' | 'occasion' | string;
  promotedToTrait: boolean;
  sessionCount: number | null;
  traitSessionCount: number | null;
  evidenceCount: number;
  firstSeen: string | null;
  lastSeen: string | null;
  why: string;
  downgradedFrom: string | null;
  normalizeKey: string;
  valence: string | null;
  originals: string[];
  edgeIds: string[];
}

interface AffectiveJournalItem {
  id: number;
  at: string;
  edge_id: string | null;
  op: string;
  before: string | null;
  after: string | null;
  actor: string;
}

interface MagpieItem {
  id: string;
  kind: string;
  scope: string;
  tags: string[];
  timestamp: string;
  content: string;
  why?: string;
}

interface MagpieState {
  ok: boolean;
  items: MagpieItem[];
  footer?: string;
  context?: string;
  error?: string;
}

interface HindsightBank {
  id: string;
  name: string;
}

interface HindsightPage {
  id: string;
  title: string;
  updatedAt?: string;
  summary?: string;
}

interface HindsightState {
  ok: boolean;
  online: boolean;
  url?: string;
  banks: HindsightBank[];
  activeBankId: string | null;
  pages: HindsightPage[];
  error?: string;
}

type SourceTab = 'mneme' | 'magpie' | 'hindsight';
type MnemeSubView = 'memory' | 'entity' | 'status' | 'persona' | 'affective' | 'diary' | 'settings';

interface State {
  tab: SourceTab;
  mnemeView: MnemeSubView;
  viewMode: 'cards' | 'timeline';
  loading: boolean;
  autoRefresh: boolean;
  mnemeQuery: string;
  mnemeType: string;
  mnemeMinImportance: number;
  mnemeStatusFilter: 'active' | 'pinned' | 'archived' | 'deposited';
  mnemeSort: 'updated' | 'created' | 'importance' | 'accessed';
  showAddMneme: boolean;
  editingItem: MnemeItem | null;
  expandedIds: Set<string>;
  mneme: MnemeState;

  entityQuery: string;
  entities: EntitySummary[];
  entitiesTotal: number;
  selectedEntity: EntityDetail | null;

  statusData: MnemeStatus | null;
  statusLegacyOpen: boolean;
  statusMaintDays: string;
  statusMaintVacuum: boolean;
  statusMaintArmed: boolean;
  statusMaintEstimating: boolean;
  statusMaintRunning: boolean;
  statusMaintError: string;
  statusMaintReport: NonNullable<MnemeStatus['maintenance']> | null;
  statusMaintResult: {
    olderThanDays: number;
    size: { before_bytes: number; after_bytes: number };
    cleared: { dream_run_inputs: number; archived_embeddings: number; distill_records: number };
    vacuum: { ran: boolean; error: string | null };
    receipt: number | null;
    duration_ms: number;
  } | null;
  statusConflictOpenIds: Set<string>;
  statusConflictCopiedKey: string | null;
  statusConflictBusy: boolean;
  statusRestoringId: string;
  statusDreamRunning: boolean;
  statusDreamError: string;
  statusDreamResult: NonNullable<NonNullable<MnemeStatus['dreamTakeover']>['lastTakeover']> | null;
  personaData: PersonaData | null;
  settingsData: SettingsData | null;
  newRuleText: string;

  diaryBuckets: DiaryBucket[];
  selectedDiaryBucket: string | null;
  selectedDiaryDate: string | null;
  diaryEntry: DiaryEntryDetail | null;
  diaryLoading: boolean;
  diaryWriting: boolean;
  diaryTakeover: DiaryTakeoverState | null;
  diaryPaper: 'plain' | 'ruled' | 'grid';

  affectiveLoading: boolean;
  affectiveError: string;
  affectiveItems: AffectiveGroup[];
  affectiveTotalEdges: number;
  affectiveSkippedEdges: number;
  affectiveArchivedEdges: number;
  affectiveTruncated: boolean;
  affectivePerson: string;
  affectiveEmotion: string;
  affectivePersonDraft: string;
  affectiveEmotionDraft: string;
  affectiveRenamingKey: string | null;
  affectiveRenamingValue: string;
  affectiveApplyBusy: string | null;
  affectiveApplyError: string;
  affectiveArchOpen: boolean;
  affectiveArchived: AffectiveGroup[] | null;
  affectiveJournal: AffectiveJournalItem[];

  query: string;
  scope: string;
  showAdd: boolean;
  magpie: MagpieState;
  hindsight: HindsightState;
  selectedPage: { id: string; title: string; content: string } | null;
  notice: string;
}

const TYPE_LABELS: Record<string, string> = {
  all: '全部',
  preference: '偏好',
  project: '项目',
  decision: '决策',
  history: '历史',
  pattern: '规律',
  summary: '小结',
  rejected_solution: '被否决方案',
  pitfall: '踩坑记录',
  constraint: '工程约束',
  document: '文档',
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
  organization: '组织',
  person: '人物',
  project: '项目',
  technology: '技术',
  concept: '概念',
  other: '其他',
};

const TOKEN_OPS = [
  'dream_consolidate',
  'summarize_compress',
  'entity_extract',
  'dream_summarize',
  'sleep_pattern',
  'write_admission',
] as const;

const TOKEN_OP_LABELS: Record<string, string> = {
  dream_consolidate: '记忆巩固',
  summarize_compress: '会话蒸馏',
  entity_extract: '实体抽取',
  dream_summarize: '总览摘要',
  sleep_pattern: '睡眠模式',
  write_admission: '写入准入',
};

const state: State = {
  tab: 'mneme',
  mnemeView: 'memory',
  viewMode: 'cards',
  loading: true,
  autoRefresh: true,
  mnemeQuery: '',
  mnemeType: 'all',
  mnemeMinImportance: 0,
  mnemeStatusFilter: 'active',
  mnemeSort: 'updated',
  showAddMneme: false,
  editingItem: null,
  expandedIds: new Set(),
  mneme: { ok: true, total: 0, types: [], items: [] },

  entityQuery: '',
  entities: [],
  entitiesTotal: 0,
  selectedEntity: null,

  statusData: null,
  statusLegacyOpen: false,
  statusMaintDays: '7',
  statusMaintVacuum: false,
  statusMaintArmed: false,
  statusMaintEstimating: false,
  statusMaintRunning: false,
  statusMaintError: '',
  statusMaintReport: null,
  statusMaintResult: null,
  statusConflictOpenIds: new Set(),
  statusConflictCopiedKey: null,
  statusConflictBusy: false,
  statusRestoringId: '',
  statusDreamRunning: false,
  statusDreamError: '',
  statusDreamResult: null,
  personaData: null,
  settingsData: null,
  newRuleText: '',

  diaryBuckets: [],
  selectedDiaryBucket: null,
  selectedDiaryDate: null,
  diaryEntry: null,
  diaryLoading: false,
  diaryWriting: false,
  diaryTakeover: null,
  diaryPaper: 'grid',

  affectiveLoading: false,
  affectiveError: '',
  affectiveItems: [],
  affectiveTotalEdges: 0,
  affectiveSkippedEdges: 0,
  affectiveArchivedEdges: 0,
  affectiveTruncated: false,
  affectivePerson: '',
  affectiveEmotion: '',
  affectivePersonDraft: '',
  affectiveEmotionDraft: '',
  affectiveRenamingKey: null,
  affectiveRenamingValue: '',
  affectiveApplyBusy: null,
  affectiveApplyError: '',
  affectiveArchOpen: false,
  affectiveArchived: null,
  affectiveJournal: [],

  query: '',
  scope: 'all',
  showAdd: false,
  magpie: { ok: true, items: [] },
  hindsight: { ok: false, online: false, banks: [], activeBankId: null, pages: [] },
  selectedPage: null,
  notice: '',
};

const app = new App({ name: 'Memory Viewer', version: '1.2.0' }, {});

function esc(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTime(iso?: string): string {
  if (!iso) return '';
  return iso.replace('T', ' ').slice(0, 16);
}

function fmtRelTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return fmtTime(iso);
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}天前`;
  return iso.slice(0, 10);
}

const TYPE_DOT_COLORS: Record<string, string> = {
  preference: '#f59e0b',
  project: '#22c55e',
  decision: '#3b82f6',
  summary: '#a855f7',
  history: '#94a3b8',
  pattern: '#94a3b8',
  pitfall: '#ef4444',
  constraint: '#0ea5e9',
  rejected_solution: '#f97316',
  document: '#64748b',
};

function typeDotColor(t: string): string {
  return TYPE_DOT_COLORS[t] || '#64748b';
}

function typeLabel(t: string): string {
  return TYPE_LABELS[t] || t;
}

function entityTypeLabel(t: string): string {
  return ENTITY_TYPE_LABELS[t] || t;
}

function tokenOpLabel(op: string): string {
  return TOKEN_OP_LABELS[op] || op;
}

function tokenCompact(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
  return String(n);
}

function formatBytes(n?: number | null): string {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '—';
  if (v < 1024) return `${Math.round(v)} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1073741824) return `${(v / 1048576).toFixed(2)} MB`;
  return `${(v / 1073741824).toFixed(2)} GB`;
}

function chartScale(dayMax: number): { step: number; max: number; labels: number[] } | null {
  if (!Number.isFinite(dayMax) || dayMax <= 0) return null;
  const exp = Math.pow(10, Math.floor(Math.log10(dayMax / 4)));
  const steps = [1, 2, 2.5, 5, 10].map((m) => m * exp).filter((s) => Number.isInteger(s));
  let step = steps[steps.length - 1] || Math.ceil(dayMax / 4);
  for (const s of steps) {
    if (s * 4 >= dayMax) {
      step = s;
      break;
    }
  }
  return { step, max: step * 4, labels: [4, 3, 2, 1].map((k) => k * step) };
}

function chartAxisLabel(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) >= 1e6) {
    const m = n / 1e6;
    return m % 1 === 0 ? `${m}M` : `${m.toFixed(1)}M`;
  }
  if (Math.abs(n) >= 1e3) {
    const k = n / 1e3;
    return k % 1 === 0 ? `${k}K` : `${k.toFixed(1)}K`;
  }
  return String(n);
}

function heatQuartiles(days: Array<{ total: number }>): [number, number, number] {
  const pos = days.map((d) => d.total).filter((v) => v > 0).sort((a, b) => a - b);
  if (!pos.length) return [0, 0, 0];
  const pick = (p: number) => pos[Math.min(pos.length - 1, Math.floor(p * pos.length))];
  return [pick(0.25), pick(0.5), pick(0.75)];
}

function heatLevel(n: number, q: [number, number, number]): number {
  return n <= 0 ? 0 : n > q[2] ? 4 : n > q[1] ? 3 : n > q[0] ? 2 : 1;
}

function wordDiff(aText: string, bText: string): Array<{ kind: 'same' | 'del' | 'ins'; text: string }> | null {
  const HAN = /^[\u{3400}-\u{4DBF}\u{4E00}-\u{9FFF}\u{F900}-\u{FAFF}]+$/u;
  const tokenize = (s: string) =>
    (s || '')
      .split(/([\u{3400}-\u{4DBF}\u{4E00}-\u{9FFF}\u{F900}-\u{FAFF}]+)/u)
      .filter(Boolean)
      .flatMap((seg) =>
        HAN.test(seg) ? [...seg] : seg.split(/(?=[^\p{L}\p{N}])|(?<=[^\p{L}\p{N}])/u).filter(Boolean)
      );
  const a = tokenize((aText || '').slice(0, 800));
  const b = tokenize((bText || '').slice(0, 800));
  const n = a.length;
  const m = b.length;
  if (n === 0 && m === 0) return null;
  if (n > 800 || m > 800) return null;
  const dp = new Int32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[at(i, j)] = a[i] === b[j] ? dp[at(i + 1, j + 1)] + 1 : Math.max(dp[at(i + 1, j)], dp[at(i, j + 1)]);
    }
  }
  const ops: Array<{ kind: 'same' | 'del' | 'ins'; text: string }> = [];
  const push = (kind: 'same' | 'del' | 'ins', text: string) => {
    const last = ops[ops.length - 1];
    if (last && last.kind === kind) last.text += text;
    else ops.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('same', a[i]);
      i++;
      j++;
    } else if (dp[at(i + 1, j)] >= dp[at(i, j + 1)]) {
      push('del', a[i]);
      i++;
    } else {
      push('ins', b[j]);
      j++;
    }
  }
  while (i < n) {
    push('del', a[i]);
    i++;
  }
  while (j < m) {
    push('ins', b[j]);
    j++;
  }
  if (ops.filter((o) => o.kind !== 'same').length > 200) return null;
  return ops;
}

function setNotice(msg: string) {
  state.notice = msg;
  render();
  if (msg) {
    setTimeout(() => {
      if (state.notice === msg) {
        state.notice = '';
        render();
      }
    }, 3000);
  }
}

async function refreshMneme(append = false) {
  state.loading = true;
  render();
  try {
    const offset = append ? state.mneme.items.length : 0;
    const res = await app.callServerTool({
      name: 'app_list_mneme',
      arguments: {
        query: state.mnemeQuery.trim() || undefined,
        type: state.mnemeType,
        status: state.mnemeStatusFilter,
        sort: state.mnemeSort,
        limit: 50,
        offset,
      },
    });
    if (res.structuredContent) {
      const next = res.structuredContent as unknown as MnemeState;
      if (append && next.ok) {
        state.mneme = {
          ...next,
          items: [...state.mneme.items, ...next.items],
        };
      } else {
        state.mneme = next;
      }
    }
  } catch (err) {
    state.mneme = {
      ok: false,
      total: 0,
      types: [],
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    state.loading = false;
    render();
  }
}

async function loadEntities() {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_mneme_entities',
      arguments: { query: state.entityQuery.trim() || undefined, limit: 80 },
    });
    const data = res.structuredContent as unknown as {
      ok: boolean;
      total: number;
      items: EntitySummary[];
    };
    if (data?.ok) {
      state.entities = data.items || [];
      state.entitiesTotal = data.total || 0;
      if (!state.selectedEntity && state.entities.length > 0) {
        await selectEntity(state.entities[0].id);
        return;
      }
    }
  } finally {
    state.loading = false;
    render();
  }
}

async function selectEntity(entityId?: string, name?: string) {
  try {
    const res = await app.callServerTool({
      name: 'app_mneme_entity_detail',
      arguments: entityId ? { entityId } : { name },
    });
    state.selectedEntity = res.structuredContent as unknown as EntityDetail;
  } catch (err) {
    state.selectedEntity = {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
  render();
}

async function loadStatus() {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'app_mneme_status', arguments: {} });
    const data = res.structuredContent as unknown as MnemeStatus;
    state.statusData = data;
    if (data?.maintenance && !state.statusMaintReport) {
      state.statusMaintReport = data.maintenance;
      state.statusMaintDays = String(data.maintenance.olderThanDays ?? 7);
    }
  } finally {
    state.loading = false;
    render();
  }
}

async function loadPersona() {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'app_mneme_persona', arguments: {} });
    const data = res.structuredContent as unknown as { ok: boolean; persona?: PersonaData };
    if (data?.ok && data.persona) {
      state.personaData = data.persona;
    }
  } finally {
    state.loading = false;
    render();
  }
}

async function loadSettings() {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'app_mneme_settings', arguments: {} });
    state.settingsData = res.structuredContent as unknown as SettingsData;
  } finally {
    state.loading = false;
    render();
  }
}

async function switchMnemeView(view: MnemeSubView) {
  state.mnemeView = view;
  render();
  if (view === 'memory' && state.mneme.items.length === 0) await refreshMneme(false);
  if (view === 'diary' && state.diaryBuckets.length === 0) await loadDiaries();
  if (view === 'entity' && state.entities.length === 0) await loadEntities();
  if (view === 'status' && !state.statusData) await loadStatus();
  if (view === 'persona' && !state.personaData) await loadPersona();
  if (view === 'affective' && state.affectiveItems.length === 0 && !state.affectiveLoading) await loadAffective();
  if (view === 'settings' && !state.settingsData) await loadSettings();
}

async function loadAffective() {
  state.affectiveLoading = true;
  state.affectiveError = '';
  render();
  try {
    const [mainRes, journalRes] = await Promise.all([
      app.callServerTool({
        name: 'app_mneme_affective',
        arguments: {
          person: state.affectivePerson || undefined,
          emotion: state.affectiveEmotion || undefined,
          limit: 400,
        },
      }),
      app.callServerTool({
        name: 'app_mneme_affective_journal',
        arguments: { limit: 8 },
      }),
    ]);
    const main = mainRes.structuredContent as unknown as {
      ok?: boolean;
      items?: AffectiveGroup[];
      totalEdges?: number;
      skippedEdges?: number;
      archivedEdges?: number;
      truncated?: boolean;
      error?: string;
    };
    if (main?.ok) {
      state.affectiveItems = main.items || [];
      state.affectiveTotalEdges = main.totalEdges || 0;
      state.affectiveSkippedEdges = main.skippedEdges || 0;
      state.affectiveArchivedEdges = main.archivedEdges || 0;
      state.affectiveTruncated = Boolean(main.truncated);
    } else {
      state.affectiveError = main?.error || '读取情绪归因失败';
    }
    const jData = journalRes.structuredContent as unknown as { ok?: boolean; items?: AffectiveJournalItem[] };
    if (jData?.ok) {
      state.affectiveJournal = jData.items || [];
    }
    if (state.affectiveArchOpen) {
      await loadArchivedAffective(false);
    }
  } catch (err) {
    state.affectiveError = err instanceof Error ? err.message : String(err);
  } finally {
    state.affectiveLoading = false;
    render();
  }
}

async function loadArchivedAffective(rerender = true) {
  try {
    const res = await app.callServerTool({
      name: 'app_mneme_affective',
      arguments: { archived: true, limit: 400 },
    });
    const data = res.structuredContent as unknown as { ok?: boolean; items?: AffectiveGroup[] };
    state.affectiveArchived = data?.ok ? data.items || [] : [];
  } catch {
    state.affectiveArchived = [];
  }
  if (rerender) render();
}

async function applyAffectiveAction(
  op: 'rename' | 'archive' | 'restore' | 'promote' | 'demote',
  edgeIds: string[],
  busyKey: string,
  emotion?: string
) {
  if (state.affectiveApplyBusy || !edgeIds.length) return;
  state.affectiveApplyBusy = busyKey;
  state.affectiveApplyError = '';
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_mneme_affective_apply',
      arguments: { op, edgeIds, emotion },
    });
    const data = res.structuredContent as unknown as { ok?: boolean; error?: string; failures?: unknown[] };
    if (!data?.ok) {
      state.affectiveApplyError = `没改成：${data?.error || '操作失败'}`;
    } else if (Array.isArray(data.failures) && data.failures.length > 0) {
      state.affectiveApplyError = '部分边没改成，其余已生效。';
    }
    if (op === 'rename') state.affectiveRenamingKey = null;
    await loadAffective();
  } catch (err) {
    state.affectiveApplyError = `没改成：${err instanceof Error ? err.message : String(err)}`;
  } finally {
    state.affectiveApplyBusy = null;
    render();
  }
}

async function loadDiaries() {
  state.diaryLoading = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'app_mneme_diaries', arguments: {} });
    const data = res.structuredContent as unknown as {
      ok?: boolean;
      buckets?: DiaryBucket[];
      takeover?: DiaryTakeoverState;
    };
    if (data?.takeover) {
      state.diaryTakeover = data.takeover;
    }
    if (data?.ok) {
      state.diaryBuckets = data.buckets || [];
      if (state.diaryBuckets.length > 0) {
        const currentBucket =
          state.diaryBuckets.find((b) => b.key === state.selectedDiaryBucket) || state.diaryBuckets[0];
        state.selectedDiaryBucket = currentBucket.key;
        const targetDate =
          currentBucket.entries.find((e) => e.date === state.selectedDiaryDate)?.date ||
          currentBucket.entries[0]?.date ||
          null;
        if (targetDate) {
          await selectDiaryEntry(currentBucket.key, targetDate);
          return;
        }
      }
    }
  } finally {
    state.diaryLoading = false;
    render();
  }
}

async function runDiaryNow() {
  if (state.diaryWriting) return;
  state.diaryWriting = true;
  render();
  try {
    const bucket = state.selectedDiaryBucket || '';
    const agentId = bucket.startsWith('agents/') ? bucket.slice('agents/'.length) : '';
    const res = await app.callServerTool({
      name: 'app_mneme_diary_run',
      arguments: { force: true, ...(agentId ? { agentId } : {}) },
    });
    const out = res.structuredContent as unknown as {
      ok?: boolean;
      skipped?: boolean;
      status?: string;
      date?: string;
      agentId?: string;
      message?: string;
      error?: string;
    };
    setNotice(out?.message || out?.error || (out?.ok ? '日记生成完成' : '日记生成失败'));
    if (out?.status === 'written' && out.agentId && out.date) {
      state.selectedDiaryBucket = `agents/${out.agentId}`;
      state.selectedDiaryDate = out.date;
    }
    await loadDiaries();
  } catch (err) {
    setNotice(`日记生成失败：${err instanceof Error ? err.message : String(err)}`);
  } finally {
    state.diaryWriting = false;
    render();
  }
}

async function selectDiaryEntry(bucket: string, date: string) {
  state.selectedDiaryBucket = bucket;
  state.selectedDiaryDate = date;
  state.diaryLoading = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_mneme_diary_entry',
      arguments: { bucket, date },
    });
    state.diaryEntry = (res.structuredContent as unknown as DiaryEntryDetail) || {
      ok: false,
      error: '无法读取日记内容',
    };
  } catch (err) {
    state.diaryEntry = {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    state.diaryLoading = false;
    render();
  }
}

function mnemeFingerprint(m: MnemeState): string {
  const top = (m.items || []).slice(0, 10).map((i) => `${i.id}:${i.updatedAt}:${i.pinned ? 1 : 0}`).join('|');
  return `${m.activeTotal ?? m.total}:${m.archivedTotal ?? 0}:${m.pinnedTotal ?? 0}:${top}`;
}

let silentRefreshing = false;
async function silentRefreshMneme() {
  if (silentRefreshing || state.loading || !state.autoRefresh) return;
  if (document.visibilityState !== 'visible') return;
  if (state.tab !== 'mneme' || state.mnemeView !== 'memory') return;
  if (state.showAddMneme || state.editingItem || state.showAdd) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

  silentRefreshing = true;
  try {
    const res = await app.callServerTool({
      name: 'app_list_mneme',
      arguments: {
        query: state.mnemeQuery.trim() || undefined,
        type: state.mnemeType,
        status: state.mnemeStatusFilter,
        sort: state.mnemeSort,
        limit: Math.max(50, state.mneme.items.length || 50),
        offset: 0,
      },
    });
    if (res.structuredContent) {
      const next = res.structuredContent as unknown as MnemeState;
      if (next.ok && mnemeFingerprint(next) !== mnemeFingerprint(state.mneme)) {
        const scrollY = window.scrollY;
        state.mneme = next;
        render();
        window.scrollTo(0, scrollY);
      }
    }
  } catch {
    // ignore background poll errors
  } finally {
    silentRefreshing = false;
  }
}

async function refreshMagpie() {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_list_magpie',
      arguments: {
        query: state.query.trim() || undefined,
        scope: state.scope,
        limit: 50,
      },
    });
    if (res.structuredContent) {
      state.magpie = res.structuredContent as unknown as MagpieState;
    }
  } catch (err) {
    state.magpie = {
      ok: false,
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    state.loading = false;
    render();
  }
}

async function refreshHindsight(bankId?: string) {
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_list_hindsight',
      arguments: { bankId: bankId || state.hindsight.activeBankId || undefined },
    });
    if (res.structuredContent) {
      state.hindsight = res.structuredContent as unknown as HindsightState;
    }
  } catch (err) {
    state.hindsight = {
      ok: false,
      online: false,
      banks: [],
      activeBankId: null,
      pages: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    state.loading = false;
    render();
  }
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderEgoGraph(detail: EntityDetail): string {
  const entity = detail.entity;
  const rels = (detail.relations || []).slice(0, 12);
  if (!entity || rels.length === 0) {
    return `<div class="muted" style="padding:12px;">暂无可绘制的关系边</div>`;
  }
  const width = 460;
  const height = 250;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 165;
  const ry = 88;

  const neighborsMap = new Map<string, { id: string; name: string; type: string; relType: string; dir: 'in' | 'out' }>();
  for (const r of rels) {
    const isOut = r.direction === 'out';
    const nid = isOut ? r.toId : r.fromId;
    const nname = isOut ? r.toName : r.fromName;
    const ntype = isOut ? r.toType : r.fromType;
    if (nid && !neighborsMap.has(nid)) {
      neighborsMap.set(nid, { id: nid, name: nname, type: ntype, relType: r.type, dir: r.direction });
    }
  }
  const neighbors = Array.from(neighborsMap.values());

  const edgesSvg: string[] = [];
  const nodesSvg: string[] = [];

  const nodePalette = ['#8b5cf6', '#f59e0b', '#22c55e', '#06b6d4', '#ec4899', '#3b82f6'];
  neighbors.forEach((n, i) => {
    const angle = (i / Math.max(neighbors.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const radiusScale = i % 2 === 0 ? 1 : 0.78;
    const nx = cx + Math.cos(angle) * rx * radiusScale;
    const ny = cy + Math.sin(angle) * ry * radiusScale;
    const color = nodePalette[i % nodePalette.length];
    edgesSvg.push(
      `<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--muted)" stroke-opacity="0.38" stroke-width="1.5" />`
    );
    const label = n.name.length > 16 ? n.name.slice(0, 15) + '…' : n.name;
    nodesSvg.push(
      `<g class="graph-node" data-entity-id="${esc(n.id)}" style="cursor:pointer;">
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="10" fill="${color}" stroke="var(--bg)" stroke-width="2" />
        <text x="${nx.toFixed(1)}" y="${(ny + 22).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="currentColor">${esc(label)}</text>
      </g>`
    );
  });

  const centerLabel = entity.name.length > 16 ? entity.name.slice(0, 15) + '…' : entity.name;
  return `
    <svg viewBox="0 0 ${width} ${height}" class="ego-svg">
      ${edgesSvg.join('')}
      ${nodesSvg.join('')}
      <g>
        <circle cx="${cx}" cy="${cy}" r="14" fill="#8b5cf6" stroke="#3b82f6" stroke-width="2.5" />
        <text x="${cx}" y="${cy + 27}" text-anchor="middle" font-size="11.5" font-weight="600" fill="currentColor">${esc(centerLabel)}</text>
      </g>
    </svg>
  `;
}

function typeTone(t: string): string {
  if (t === 'decision') return 'tone-good';
  if (t === 'constraint') return 'tone-warn';
  if (t === 'pitfall' || t === 'rejected_solution') return 'tone-bad';
  if (t === 'preference' || t === 'project') return 'tone-info';
  return 'tone-muted';
}

function renderStars(imp: number): string {
  const n = Math.max(1, Math.min(5, Math.round(imp || 3)));
  return `<span class="stars" title="重要度 ${n}/5">${'★'.repeat(n)}<span class="stars-dim">${'☆'.repeat(5 - n)}</span></span>`;
}

function renderMemoryCard(m: MnemeItem): string {
  const expanded = state.expandedIds.has(m.id);
  const long = m.content.length > 180;
  const displayContent = expanded || !long ? m.content : m.content.slice(0, 180) + '…';
  const dot = typeDotColor(m.type);
  const scopeTxt = m.workspaceScope && m.workspaceScope !== 'global' ? m.workspaceScope.split('/').pop() || m.workspaceScope : m.workspaceScope;
  return `
    <div class="dsh-card ${m.pinned ? 'card-pinned' : ''}">
      <div class="dsh-card-top">
        <span class="dsh-type">
          <span class="type-dot" style="background:${dot};"></span>
          <span>${esc(typeLabel(m.type))}</span>
          ${m.pinned ? `<span class="badge pin">置顶</span>` : ''}
        </span>
        <span class="dsh-time" title="${esc(fmtTime(m.updatedAt))}">${esc(fmtRelTime(m.updatedAt))}</span>
      </div>
      <div class="dsh-card-title">${esc(m.title)}</div>
      <div class="dsh-card-body ${expanded ? 'expanded' : ''}">${esc(displayContent)}</div>
      ${long ? `<button class="link-btn" data-toggle-expand="${esc(m.id)}">${expanded ? '收起' : '展开全文'}</button>` : ''}
      ${
        m.tags.length > 0
          ? `<div class="tags">${m.tags.slice(0, 4).map((t) => `<button class="tag tag-btn" data-tag-search="${esc(t)}">#${esc(t)}</button>`).join('')}</div>`
          : ''
      }
      <div class="dsh-card-foot">
        <div class="dsh-foot-left">
          ${renderStars(m.importance)}
          ${scopeTxt ? `<span class="scope-chip" title="${esc(m.workspaceScope || '')}">${esc(scopeTxt)}</span>` : ''}
          <span class="muted">${esc(m.source || 'manual')}</span>
        </div>
        <div class="card-actions">
          <button class="icon-btn" data-pin-mneme="${esc(m.id)}">${m.pinned ? '取消置顶' : '置顶'}</button>
          <button class="icon-btn" data-edit-mneme="${esc(m.id)}">编辑</button>
          <button class="icon-btn danger" data-del-mneme="${esc(m.id)}">删除</button>
        </div>
      </div>
    </div>
  `;
}

function renderMnemeMemoryView(): string {
  const { items: rawItems, total, types, activeTotal = 0, archivedTotal = 0, pinnedTotal = 0, error } = state.mneme;
  const items = state.mnemeMinImportance > 0 ? rawItems.filter((i) => i.importance >= state.mnemeMinImportance) : rawItems;

  const typeChips = [
    `<button class="dot-chip ${state.mnemeType === 'all' ? 'active' : ''}" data-mneme-type="all"><span class="ring-dot"></span><span>全部</span><span class="chip-num">${activeTotal}</span></button>`,
    ...types.map(
      (t) =>
        `<button class="dot-chip ${state.mnemeType === t.type ? 'active' : ''}" data-mneme-type="${esc(t.type)}"><span class="type-dot" style="background:${typeDotColor(t.type)};"></span><span>${esc(typeLabel(t.type))}</span><span class="chip-num">${t.count}</span></button>`
    ),
  ].join('');

  let listHtml = '';
  if (error) {
    listHtml = `<div class="empty error-box">读取失败：${esc(error)}</div>`;
  } else if (items.length === 0 && !state.loading) {
    listHtml = `<div class="empty">当前筛选下没有 Mneme 记忆</div>`;
  } else if (state.viewMode === 'timeline') {
    const groups = new Map<string, MnemeItem[]>();
    for (const m of items) {
      const day = (m.updatedAt || m.createdAt || '未知日期').slice(0, 10);
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day)!.push(m);
    }
    listHtml = `<div class="mem-scroll">` + Array.from(groups.entries())
      .map(
        ([day, dayItems]) => `
        <div class="timeline-group">
          <div class="timeline-day">${esc(day)} <span class="muted">(${dayItems.length})</span></div>
          <div class="cards-grid" style="padding:8px 0 14px;">${dayItems.map(renderMemoryCard).join('')}</div>
        </div>
      `
      )
      .join('') + `</div>`;
  } else {
    listHtml = `<div class="cards-grid">${items.map(renderMemoryCard).join('')}</div>`;
  }

  const hasMore = rawItems.length < total;

  return `
    <div class="mem-layout">
      <aside class="mem-sidebar">
        <div class="side-colhead">检索记忆</div>
        <div class="search-wrap">
          <span class="search-ico">${dshIcon('search', 14)}</span>
          <input id="mneme-search-input" class="input search-inp" type="search" placeholder="搜索记忆…" value="${esc(state.mnemeQuery)}" />
        </div>
        <select id="mneme-sort" class="select" style="width:100%;">
          <option value="updated" ${state.mnemeSort === 'updated' ? 'selected' : ''}>最近更新</option>
          <option value="created" ${state.mnemeSort === 'created' ? 'selected' : ''}>创建时间</option>
          <option value="importance" ${state.mnemeSort === 'importance' ? 'selected' : ''}>重要性</option>
          <option value="accessed" ${state.mnemeSort === 'accessed' ? 'selected' : ''}>最近访问</option>
        </select>

        <div class="side-section side-section-sep">
          <div class="side-colhead">重要性</div>
          <div class="side-pills">
            ${[
              { v: 0, l: '全部' },
              { v: 3, l: '★ 3+' },
              { v: 4, l: '★ 4+' },
              { v: 5, l: '★ 5+' },
            ]
              .map(
                (o) =>
                  `<button class="side-pill ${state.mnemeMinImportance === o.v ? 'active' : ''}" data-min-imp="${o.v}">${o.l}</button>`
              )
              .join('')}
          </div>
          <div class="side-pills">
            <button class="side-pill ${state.mnemeStatusFilter === 'active' ? 'active' : ''}" data-mneme-status="active">活跃 ${activeTotal}</button>
            <button class="side-pill ${state.mnemeStatusFilter === 'pinned' ? 'active' : ''}" data-mneme-status="pinned">置顶 ${pinnedTotal}</button>
            <button class="side-pill ${state.mnemeStatusFilter === 'deposited' ? 'active' : ''}" data-mneme-status="deposited">已沉淀</button>
            <button class="side-pill ${state.mnemeStatusFilter === 'archived' ? 'active' : ''}" data-mneme-status="archived">已归档 ${archivedTotal}</button>
          </div>
        </div>

        <div class="side-actions side-section-sep">
          <button class="btn" id="toggle-add-mneme" style="flex:1;">+ 新建记忆</button>
        </div>
        <div class="side-actions">
          <button class="foot-btn" id="export-json" style="flex:1;">导出 JSON</button>
          <button class="foot-btn" id="export-md" style="flex:1;">导出 MD</button>
        </div>
      </aside>

      <section class="mem-main">
        <div class="dot-bar">
          <div class="dot-chips">${typeChips}</div>
          <div class="dot-bar-right">
            <span class="xcount">共 ${total} 条</span>
            <button class="foot-btn" id="mneme-search-btn">${dshIcon('refresh', 12)} 刷新</button>
          </div>
        </div>

    ${
      state.showAddMneme
        ? `
      <form id="add-mneme-form" class="add-form" style="margin:12px 20px 0;">
        <div class="form-title">新建 Mneme 记忆</div>
        <div class="form-row">
          <select name="type" class="select">
            <option value="preference">preference（偏好）</option>
            <option value="project">project（项目）</option>
            <option value="decision">decision（决策）</option>
            <option value="pitfall">pitfall（踩坑）</option>
            <option value="constraint">constraint（约束）</option>
            <option value="history">history（历史）</option>
            <option value="rejected_solution">rejected_solution（否决方案）</option>
          </select>
          <select name="importance" class="select">
            <option value="5">重要度 5</option>
            <option value="4" selected>重要度 4</option>
            <option value="3">重要度 3</option>
            <option value="2">重要度 2</option>
            <option value="1">重要度 1</option>
          </select>
          <input name="workspaceScope" class="input" placeholder="作用域（如 global）" value="global" />
        </div>
        <input name="title" class="input" placeholder="简短唯一标题（可选）" />
        <textarea name="content" class="textarea" rows="3" placeholder="输入记忆内容..." required></textarea>
        <input name="tags" class="input" placeholder="标签，逗号分隔（如 workflow, typescript）" />
        <div class="form-actions">
          <button type="button" class="btn" id="cancel-add-mneme">取消</button>
          <button type="submit" class="btn primary">保存</button>
        </div>
      </form>
    `
        : ''
    }

    ${
      state.editingItem
        ? `
      <form id="edit-mneme-form" class="add-form" style="margin:12px 20px 0;">
        <div class="form-title">编辑记忆：${esc(state.editingItem.title)}</div>
        <div class="form-row">
          <select name="type" class="select">
            ${['preference', 'project', 'decision', 'history', 'summary', 'rejected_solution', 'pitfall', 'constraint', 'document']
              .map(
                (t) => `<option value="${t}" ${state.editingItem?.type === t ? 'selected' : ''}>${esc(typeLabel(t))}</option>`
              )
              .join('')}
          </select>
          <select name="importance" class="select">
            ${[5, 4, 3, 2, 1]
              .map((n) => `<option value="${n}" ${state.editingItem?.importance === n ? 'selected' : ''}>重要度 ${n}</option>`)
              .join('')}
          </select>
        </div>
        <input name="title" class="input" value="${esc(state.editingItem.title)}" required />
        <textarea name="content" class="textarea" rows="4" required>${esc(state.editingItem.content)}</textarea>
        <input name="tags" class="input" value="${esc(state.editingItem.tags.join(', '))}" placeholder="标签，逗号分隔" />
        <div class="form-actions">
          <button type="button" class="btn" id="cancel-edit-mneme">取消</button>
          <button type="submit" class="btn primary">更新</button>
        </div>
      </form>
    `
        : ''
    }

    ${listHtml}

    ${
      hasMore
        ? `<div class="load-more"><button class="foot-btn" id="mneme-load-more">加载更多（${rawItems.length}/${total}）</button></div>`
        : `<div class="footer-info">${rawItems.length} / ${total}</div>`
    }
      </section>
    </div>
  `;
}

function renderMnemeEntityView(): string {
  const d = state.selectedEntity;
  return `
    <div class="ent-layout">
      <aside class="ent-rail">
        <div class="ent-rail-head">
          <div class="search-wrap">
            <span class="search-ico">${dshIcon('search', 14)}</span>
            <input id="entity-search-input" class="input search-inp" type="search" placeholder="搜索实体（${state.entitiesTotal}）…" value="${esc(state.entityQuery)}" />
          </div>
        </div>
        <div class="ent-rail-body">
          ${
            state.entities.length === 0
              ? `<div class="empty">暂无实体</div>`
              : state.entities
                  .map(
                    (e) => `
                <button class="ent-item ${d?.entity?.id === e.id ? 'active' : ''}" data-select-entity="${esc(e.id)}">
                  <span class="type-dot" style="background:${typeDotColor(e.type)};"></span>
                  <span class="ent-name">${esc(e.name)}</span>
                  <span class="ent-mentions">${e.mentionCount}</span>
                </button>
              `
                  )
                  .join('')
          }
        </div>
      </aside>
      <div class="ent-detail">
        <div class="ent-inner">
        ${
          !d || !d.ok || !d.entity
            ? `<div class="empty">${d?.error ? esc(d.error) : '从左侧选择一个实体查看图谱与详情'}</div>`
            : `
          <div class="ent-title">
            <span class="type-dot" style="width:10px;height:10px;background:${typeDotColor(d.entity.type)};"></span>
            <span>${esc(d.entity.name)}</span>
          </div>
          <div class="ent-meta">
            <span>${esc(d.entity.type)}</span>
            <span>提及 ${d.entity.mentionCount} 次</span>
          </div>
          ${
            d.attrs && d.attrs.length > 0
              ? `
            <div class="ent-layer">
              <div class="ent-layerhead">属性 <span class="ent-layercount">${d.attrs.length}</span></div>
              <div class="attr-grid">
                ${d.attrs
                  .slice(0, 12)
                  .map((a) => `<div class="attr-card"><div class="attr-key">${esc(a.key)}</div><div class="attr-val">${esc(a.value)}</div></div>`)
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
          ${
            d.relations && d.relations.length > 0
              ? `
            <div class="ent-layer">
              <div class="ent-layerhead">关系 <span class="ent-layercount">${d.relations.length}</span></div>
              <div class="rel-list">
                ${d.relations
                  .slice(0, 15)
                  .map((r) => {
                    const targetId = r.direction === 'out' ? r.toId : r.fromId;
                    const targetName = r.direction === 'out' ? r.toName : r.fromName;
                    const arrow = r.direction === 'out' ? '→' : '←';
                    return `<button class="ent-relrow" data-select-entity="${esc(targetId)}">
                      <span class="ent-reltype">${esc(r.type)}</span>
                      <span class="ent-relname">${arrow} ${esc(targetName)}</span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
          <div class="ent-layer">
            <div class="ent-layerhead">关系图谱</div>
            <div class="graph-box">${renderEgoGraph(d)}</div>
          </div>
          ${
            d.memories && d.memories.length > 0
              ? `
            <div class="ent-layer">
              <div class="ent-layerhead">关联记忆 <span class="ent-layercount">${d.memories.length}</span></div>
              <div class="list">
                ${d.memories
                  .slice(0, 6)
                  .map(
                    (m) => `<div class="dsh-card" style="cursor:default;">
                      <div class="dsh-card-title">${esc(m.title)}</div>
                      <div class="dsh-card-body">${esc(m.content.slice(0, 140))}${m.content.length > 140 ? '…' : ''}</div>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
        `
        }
        </div>
      </div>
    </div>
  `;
}

function renderMnemeStatusView(): string {
  const s = state.statusData;
  if (!s) return `<div class="empty">正在加载状态数据…</div>`;
  if (!s.ok || !s.counts) return `<div class="empty error-box">${esc(s.error || '加载失败')}</div>`;

  const c = s.counts;
  const t7 = s.token7d || {
    days: 7,
    total_calls: 0,
    input_tokens: 0,
    output_tokens: 0,
    total_tokens: 0,
    total_cost_usd: 0,
    by_operation: [],
    by_day: [],
  };
  const byOp = t7.by_operation || [];
  const ops = TOKEN_OPS.map((op) => {
    const row = byOp.find((r) => r.operation === op);
    return { op, total: Number(row?.total_tokens ?? 0) };
  });
  const unknownOps = byOp.filter((r) => !(TOKEN_OPS as readonly string[]).includes(r.operation));
  const allOps = ops.concat(unknownOps.map((r) => ({ op: r.operation, total: Number(r.total_tokens ?? 0) })));
  const grand = allOps.reduce((a, r) => a + r.total, 0);
  const consolidate = ops[0]?.total || 0;
  const opIdx = (op: string) => {
    const i = (TOKEN_OPS as readonly string[]).indexOf(op);
    return i >= 0 ? i : Math.max(0, Math.min(allOps.findIndex((r) => r.op === op), 5));
  };

  let cursor = 0;
  const segs = allOps
    .map((r, i) => {
      const len = grand > 0 ? (r.total / grand) * 100 : 0;
      const gap = Math.min(0.25, len / 4);
      const seg = Math.max(len - gap * 2, 0.4);
      const off = -(cursor + gap);
      cursor += len;
      return { ...r, i, len, seg, off };
    })
    .filter((sg) => sg.len > 0);

  // 7-day continuous UTC bars
  const endDay = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const rawDayMap = new Map((t7.by_day || []).map((d) => [String(d.day || ''), Number(d.total_tokens || 0)]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = new Date(endDay.getTime() - (6 - i) * 86400000).toISOString().slice(0, 10);
    return { day: key, total: rawDayMap.get(key) ?? 0 };
  });
  const dayMax = Math.max(0, ...days.map((d) => d.total));
  const scale = chartScale(dayMax);

  // 56-day (8-week) heatmap
  const heatDays = (s.heat56d?.by_day || []).map((d) => ({ day: String(d.day || ''), total: Number(d.total_tokens || 0) }));
  const heatCells: Array<{ key: string; total: number }> = [];
  if (heatDays.length > 0) {
    const byDayMap = new Map(heatDays.map((d) => [d.day, d.total]));
    const endHeat = new Date(`${heatDays[heatDays.length - 1].day}T00:00:00Z`);
    const startHeat = new Date(endHeat.getTime() - 55 * 86400000);
    for (let i = 0; i < 56; i++) {
      const key = new Date(startHeat.getTime() + i * 86400000).toISOString().slice(0, 10);
      heatCells.push({ key, total: byDayMap.get(key) ?? 0 });
    }
  } else {
    for (let i = 55; i >= 0; i--) {
      const key = new Date(endDay.getTime() - i * 86400000).toISOString().slice(0, 10);
      heatCells.push({ key, total: 0 });
    }
  }
  const heatQ = heatQuartiles(heatCells);
  const monthLabels: Array<{ key: string; label: string; from: number; span: number }> = [];
  heatCells.forEach((cell, i) => {
    if (i % 7 !== 0) return;
    const ym = cell.key.slice(0, 7);
    const col = Math.floor(i / 7) + 1;
    const label = `${Number(ym.slice(5, 7))}月`;
    const lastSpan = monthLabels[monthLabels.length - 1];
    if (lastSpan && lastSpan.key === ym) {
      lastSpan.span = col - lastSpan.from + 1;
    } else {
      monthLabels.push({ key: ym, label, from: col, span: 1 });
    }
  });
  const heatRowLabels = (() => {
    const startDow = heatCells.length ? new Date(`${heatCells[0].key}T00:00:00Z`).getUTCDay() : 0;
    const rows = new Array(7).fill('');
    [1, 3, 5].forEach((d, idx) => {
      rows[(d - startDow + 7) % 7] = ['一', '三', '五'][idx];
    });
    return rows;
  })();

  // 8-week consolidation sink chart
  const sinkMap = new Map((s.consolidation56d?.by_day || []).map((d) => [String(d.day || ''), d]));
  const sinkDays: Array<{ key: string; added: number; merged: number; archived: number }> = [];
  for (let w = 7; w >= 0; w--) {
    let added = 0;
    let merged = 0;
    let archived = 0;
    let first = '';
    for (let i = 6; i >= 0; i--) {
      const key = new Date(endDay.getTime() - (w * 7 + i) * 86400000).toISOString().slice(0, 10);
      if (!first) first = key;
      const row = sinkMap.get(key);
      added += Number(row?.added ?? 0);
      merged += Number(row?.merged ?? 0);
      archived += Number(row?.archived ?? 0);
    }
    sinkDays.push({ key: first, added, merged, archived });
  }
  const sinkMax = Math.max(1, ...sinkDays.map((d) => d.added));
  const sinkAddedTotal = sinkDays.reduce((acc, d) => acc + d.added, 0);
  const sinkMergedTotal = sinkDays.reduce((acc, d) => acc + d.merged, 0);
  const sinkArchivedTotal = sinkDays.reduce((acc, d) => acc + d.archived, 0);
  const sinkGap = sinkAddedTotal > 0 ? `${((sinkMergedTotal / sinkAddedTotal) * 100).toFixed(0)}%` : '—';

  const pendingCount = s.dreamStatus?.pendingConflicts ?? c.conflictCount ?? 0;
  const skipped = s.dreamStatus?.skippedReasons || [];
  const skippedTotal = skipped.reduce((sum, b) => sum + (Number(b.count) || 0), 0);

  // Legacy detail cards data
  const explorerOrder = ['preference', 'decision', 'project', 'history', 'pattern', 'summary', 'document'];
  const byTypeMap = new Map((s.byType || []).map((r) => [r.type, r.count]));
  const typeRowsHtml = explorerOrder
    .map(
      (ty) =>
        `<div class="stat-row"><span>${esc(typeLabel(ty))}</span><span class="stat-rowval">${byTypeMap.get(ty) ?? 0}</span></div>`
    )
    .join('');

  const entBreak = s.entitiesBreakdown;
  const entSampled = entBreak && entBreak.sampled < entBreak.total;
  const entRowsHtml = (entBreak?.byType || [])
    .map(
      (r) =>
        `<div class="stat-row"><span>${esc(entityTypeLabel(r.type))}</span><span class="stat-rowval">${r.count}</span></div>`
    )
    .join('');

  const vec = s.vector;
  const vecNum = !vec
    ? '未启用'
    : vec.embeddedCount > 0
      ? `${vec.embeddedCount.toLocaleString()} / ${vec.totalCount.toLocaleString()}`
      : vec.totalCount === 0
        ? '0 / 0'
        : '待索引';
  const vecCap = vec
    ? `已索引 ${vec.embeddedCount} / ${vec.totalCount} 条`
    : '未启用向量检索';

  const mir = s.mirror;
  const mirNum = mir?.status === 'ok' ? '正常' : mir?.status === 'degraded' ? '降级' : '未知';
  const mirErrText = !mir?.last_error
    ? null
    : mir.last_error === 'no-space'
      ? '磁盘空间不足'
      : mir.last_error === 'permission'
        ? '权限不足'
        : '同步失败';

  const cap = s.capacity;
  const capWarn = cap?.status === 'warn';
  const capPct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  const capChecksWarn = (cap?.checks || []).filter((chk) => chk.status === 'warn');

  const lastRun = s.dreamStatus?.lastRun;
  const lastCons = s.dreamStatus?.lastConsolidation;
  const organizedOnly = lastRun && lastRun.runType === 'organize' ? lastRun : null;
  const consRun = lastCons || (lastRun && !organizedOnly ? lastRun : null);
  const dreamNum = consRun ? fmtRelTime(consRun.createdAt) : '尚未运行';
  const dreamCap = consRun
    ? `${consRun.status || '—'}${consRun.model ? ` · ${consRun.model}` : ''}`
    : organizedOnly
      ? `最近一次后台运行是 agent 主动整理（${fmtRelTime(organizedOnly.createdAt)}），不计入巩固`
      : '尚未产生巩固记录';

  const hd = s.heatDistribution || { hot: 0, warm: 0, cold: 0, sample: 0 };
  const rs = s.recallStats;
  const recallHasData = rs && (rs.runsScanned > 0 || rs.activeCount > 0 || (rs.archive?.total ?? 0) > 0);
  const recallRate = rs && rs.rate !== null ? `${Math.round((1 - rs.rate) * 100)}%` : '—';
  const recallTop = (rs?.topRecalled || []).map((m) => (m.title || '').slice(0, 12)).join(' · ');

  // Maintenance card data
  const maintReport = state.statusMaintReport || s.maintenance;
  const maintStale = !maintReport || String(maintReport.olderThanDays) !== state.statusMaintDays.trim();
  const maintSize = maintReport?.size || { before_bytes: cap?.file_bytes ?? 0, freelist_bytes: 0, freelist_pages: 0 };
  const maintPlanned = maintReport?.planned || { dream_run_inputs: 0, archived_embeddings: 0, distill_records: 0 };
  const maintRes = state.statusMaintResult;
  const maintFreed = maintRes ? Math.max(0, (maintRes.size.before_bytes ?? 0) - (maintRes.size.after_bytes ?? 0)) : 0;

  // Dream takeover card data
  const dt = s.dreamTakeover;
  const dtRunning = state.statusDreamRunning || Boolean(dt?.running);
  const dtDshOn = Boolean(dt?.dshRunning);
  const dtLast = state.statusDreamResult || dt?.lastTakeover || null;

  // Conflicts queue & ledger
  const cq = s.conflictsQueue || { total: c.conflictCount, items: [] };
  const cqItems = cq.items || [];
  const cqHidden = cq.total > cqItems.length ? cq.total - cqItems.length : 0;
  const ledger = s.conflictLedger;

  // Workbench
  const wb = s.workbench || { feed: [], depositedTotal: 0, deposited: [], archivedTotal: 0, archived: [] };

  const renderConflictSide = (
    sideData: ConflictSideData,
    label: string,
    sideClass: string,
    opsList: Array<{ kind: 'same' | 'del' | 'ins'; text: string }> | null,
    diffSide: 'a' | 'b',
    open: boolean,
    itemId: string
  ) => {
    if (!sideData || sideData.missing) {
      return `
        <div class="mneme-conflict-side ${sideClass}">
          <div class="mneme-conflict-sidelabel">${label}</div>
          <div class="mneme-conflict-missing">
            （该记忆已不存在）
            ${sideData?.id ? `<span class="mneme-conflict-metaid" title="${esc(sideData.id)}">ID #${esc(sideData.id.slice(0, 8))}</span>` : ''}
          </div>
        </div>`;
    }
    const copyKey = `${itemId}:${diffSide}`;
    const copied = state.statusConflictCopiedKey === copyKey;
    const rawContent = sideData.content || '';
    const diffHtml = opsList
      ? `<div class="${open ? 'mneme-conflict-diff mneme-conflict-diff--full' : 'mneme-conflict-diff'}" title="差异已高亮：红=删除、绿=新增">${opsList
          .map((o) => {
            if (o.kind === 'same') return esc(o.text);
            if (o.kind === 'del' && diffSide === 'a') return `<span class="mneme-conflict-mark mneme-conflict-mark--del">${esc(o.text)}</span>`;
            if (o.kind === 'ins' && diffSide === 'b') return `<span class="mneme-conflict-mark mneme-conflict-mark--ins">${esc(o.text)}</span>`;
            return '';
          })
          .join('')}</div>`
      : `<div class="${open ? 'mneme-conflict-text' : 'mneme-conflict-snippet'}">${esc(open ? rawContent : rawContent.slice(0, 140))}</div>`;

    return `
      <div class="mneme-conflict-side ${sideClass}">
        <div class="mneme-conflict-sidelabel">${label}</div>
        <div class="mneme-conflict-sidetitle" title="${esc(sideData.title || '')}">${esc(sideData.title || '…')}</div>
        <div class="mneme-conflict-meta">
          <span class="mneme-conflict-metaval">${esc(typeLabel(sideData.type || ''))}</span>
          ${sideData.importance != null ? `<span>重要度 ${sideData.importance}</span>` : ''}
          ${sideData.id ? `<span class="mneme-conflict-metaid" title="${esc(sideData.id)}">ID #${esc(sideData.id.slice(0, 8))}</span>` : ''}
          <span>${rawContent.length} 字符</span>
          <span>${sideData.updated_at ? `更新于 ${esc(fmtRelTime(sideData.updated_at))}` : `创建于 ${esc(fmtRelTime(sideData.created_at || ''))}`}</span>
          <button type="button" class="foot-btn" style="padding:1px 6px;font-size:11px;" data-conflict-copy="${esc(copyKey)}" data-conflict-text="${esc(rawContent)}">${copied ? '本侧全文已复制' : '复制本侧'}</button>
        </div>
        ${diffHtml}
        <span class="badge mneme-badge--frozen" title="冻结中：不参与注入与巩固，等你裁决">⏸ 冻结中</span>
      </div>`;
  };

  return `
    <div class="mneme-status">
      <div class="mneme-statushead">Token 去向 · 近 7 天</div>
      <div class="mneme-kpiband">
        <div class="status-card">
          <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">7 天 token 总量</div>
          <div class="status-num">${t7.total_tokens.toLocaleString()}</div>
          <div class="status-cap">输入 ${t7.input_tokens.toLocaleString()} · 输出 ${t7.output_tokens.toLocaleString()}</div>
        </div>
        <div class="status-card">
          <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">调用次数</div>
          <div class="status-num">${t7.total_calls.toLocaleString()}</div>
          <div class="status-cap">近 7 天 · 全部后台组件</div>
        </div>
        <div class="status-card">
          <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">巩固占比</div>
          <div class="status-num">${grand > 0 ? `${((consolidate / grand) * 100).toFixed(1)}%` : '0.0%'}</div>
          <div class="status-cap">dream_consolidate · ${consolidate.toLocaleString()} token</div>
        </div>
        <div class="status-card">
          <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">待确认冲突</div>
          <div class="status-num">${pendingCount.toLocaleString()}</div>
          <div class="status-cap">来自 /dream-status · 实时</div>
        </div>
      </div>

      ${
        skipped.length > 0
          ? `<div class="status-card" style="max-width:1000px;margin:0 auto 12px;border-color:var(--pin);">
               <div class="status-num" style="font-size:16px;line-height:24px;">本轮跳过 ${skippedTotal} 条决定</div>
               <div class="status-cap" style="margin-bottom:6px;">这些决定被校验器拦下，未执行。同类原因已合并计数。</div>
               <ul style="margin:0;padding-left:16px;font-size:12px;line-height:18px;color:var(--muted);">
                 ${skipped
                   .slice(0, 4)
                   .map((b) => `<li>${esc((b.action ? `${b.action} · ` : '') + b.reason)} ×${b.count}</li>`)
                   .join('')}
               </ul>
               ${skipped.length > 4 ? `<div class="status-cap" style="margin-top:6px;">另有 ${skipped.length - 4} 类</div>` : ''}
             </div>`
          : ''
      }

      <div class="mneme-tokenflow">
        <h3 class="mneme-xcolhead">按组件 · 谁花了这些 token</h3>
        <div class="mneme-donutwrap">
          <div class="mneme-donutbox">
            <svg class="mneme-donut" id="status-donut-svg" viewBox="0 0 42 42" aria-hidden="true">
              <g transform="rotate(-90 21 21)">
                ${segs
                  .map(
                    (sg) =>
                      `<circle class="mneme-seg mneme-seg--${opIdx(sg.op) + 1}" data-donut-op="${esc(sg.op)}" cx="21" cy="21" r="15.9155" stroke-dasharray="${sg.seg.toFixed(2)} ${(100 - sg.seg).toFixed(2)}" stroke-dashoffset="${sg.off.toFixed(2)}"></circle>`
                  )
                  .join('')}
              </g>
            </svg>
            <div class="mneme-donut-center">
              <b>${esc(tokenCompact(grand))}</b>
              <span>近 7 天</span>
            </div>
          </div>
          <div class="mneme-legend" id="status-donut-legend">
            ${allOps
              .map(
                (r) => `
              <div class="mneme-legendrow" data-legend-op="${esc(r.op)}">
                <span class="mneme-legenddot mneme-dot--${opIdx(r.op) + 1}"></span>
                <span class="mneme-legendname">${esc(tokenOpLabel(r.op))}</span>
                ${r.op === 'write_admission' ? `<span class="mneme-legendsub">（只计量）</span>` : ''}
                <span class="mneme-legendval">${r.total.toLocaleString()}</span>
                <span class="mneme-legendpct">${grand > 0 ? `${((r.total / grand) * 100).toFixed(1)}%` : '0.0%'}</span>
              </div>`
              )
              .join('')}
          </div>
        </div>

        <h3 class="mneme-xcolhead" style="margin-top:14px;">按天 · 7 天趋势</h3>
        ${
          scale
            ? `<div class="mneme-bars">
                 ${scale.labels
                   .map(
                     (v, i) =>
                       `<div class="mneme-gridline" style="top:${i * 25}%"><span class="mneme-gridlabel">${esc(chartAxisLabel(v))}</span></div>`
                   )
                   .join('')}
                 <div class="mneme-barcols">
                   ${days
                     .map(
                       (d) =>
                         `<div class="mneme-barcol"><div class="mneme-bar" style="height:${Math.max((d.total / scale.max) * 100, d.total > 0 ? 1 : 0.4)}%" title="${esc(d.day)} · ${d.total.toLocaleString()}"></div></div>`
                     )
                     .join('')}
                 </div>
               </div>
               <div class="mneme-barlabels">${days.map((d) => `<span>${esc(d.day.slice(5))}</span>`).join('')}</div>`
            : `<div class="status-cap" style="margin-top:12px;">最近 7 天没有 token 记录</div>`
        }

        <div class="mneme-flowrow" style="margin-top:14px;">
          <div class="mneme-flowheat">
            <h3 class="mneme-xcolhead">8 周热力 · 每天花了多少</h3>
            <div class="mneme-heatmonths">
              ${monthLabels.map((m) => `<span style="grid-column:${m.from} / span ${m.span}">${esc(m.label)}</span>`).join('')}
            </div>
            <div class="mneme-heatwrap">
              <div class="mneme-heatrows" aria-hidden="true">${heatRowLabels.map((lbl) => `<span>${esc(lbl)}</span>`).join('')}</div>
              <div class="mneme-heatgrid">
                ${heatCells
                  .map((cell) => {
                    const lv = heatLevel(cell.total, heatQ);
                    return `<div class="${lv ? `mneme-heatcell l${lv}` : 'mneme-heatcell'}" title="${esc(cell.key)} · ${cell.total.toLocaleString()}"></div>`;
                  })
                  .join('')}
              </div>
            </div>
            <div class="mneme-heatlegend">
              <span>少</span>
              <span class="mneme-heatcell"></span>
              <span class="mneme-heatcell l1"></span>
              <span class="mneme-heatcell l2"></span>
              <span class="mneme-heatcell l3"></span>
              <span class="mneme-heatcell l4"></span>
              <span>多</span>
            </div>
          </div>

          <div class="mneme-flowsink">
            <h3 class="mneme-xcolhead">8 周沉淀 · 进来的 vs 稳住的</h3>
            ${
              sinkAddedTotal + sinkMergedTotal + sinkArchivedTotal === 0
                ? `<div class="status-cap" style="margin-top:12px;">最近还没有记录</div>`
                : `<div class="mneme-sinkchart">
                     ${sinkDays
                       .map(
                         (d) => `
                       <div class="mneme-sinkcol">
                         <div class="mneme-sinkbar mneme-sinkbar--added" style="height:${Math.max((d.added / sinkMax) * 100, d.added > 0 ? 1 : 0)}%" title="${esc(d.key)} · 新增 ${d.added}"></div>
                         <div class="mneme-sinkbar mneme-sinkbar--merged" style="height:${Math.max((d.merged / sinkMax) * 100, d.merged > 0 ? 1 : 0)}%" title="${esc(d.key)} · 巩固 ${d.merged}"></div>
                       </div>`
                       )
                       .join('')}
                   </div>`
            }
            <div class="mneme-sinklabels">${sinkDays.map((d) => `<span>${esc(d.key.slice(5))}</span>`).join('')}</div>
            <div class="mneme-sinklegend">
              <span><i class="mneme-sinkdot mneme-sinkdot--added"></i>新增 <b>${sinkAddedTotal.toLocaleString()}</b></span>
              <span><i class="mneme-sinkdot mneme-sinkdot--merged"></i>巩固 <b>${sinkMergedTotal.toLocaleString()}</b></span>
              <span>归档 <b>${sinkArchivedTotal.toLocaleString()}</b><em class="mneme-sinkoff">未画入柱</em></span>
              <span>巩固/新增 <b>${sinkGap}</b></span>
            </div>
            <div class="status-cap" style="margin-top:6px;font-size:11px;">柱高同基准：按最近 8 周单周最高新增折算</div>
            <div class="status-cap" style="margin-top:2px;font-size:11px;">巩固按去重记录数计，同一条被多轮合并只算一次</div>
          </div>
        </div>
      </div>

      <details class="mneme-legacy" id="status-legacy-details" ${state.statusLegacyOpen ? 'open' : ''}>
        <summary>详细状态卡（原「库内一览 / 后台运转」9 张，点击展开）</summary>
        <div class="mneme-statushead" style="margin-top:14px;">库内一览</div>
        <div class="mneme-statusgrid mneme-statusgrid--overview">
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">记忆总数</div>
            <div class="status-num">${c.active.toLocaleString()}</div>
            <div class="stat-rows">${typeRowsHtml}</div>
          </div>
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">实体</div>
            <div class="status-num">${(entBreak?.total ?? c.entities).toLocaleString()}</div>
            <div class="stat-rows">${entRowsHtml}</div>
            ${entSampled ? `<div class="mneme-statfoot">分类计数只统计最近 500 个实体；总数是全库</div>` : ''}
          </div>
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">向量索引</div>
            <div class="status-num">${esc(vecNum)}</div>
            <div class="status-cap">${esc(vecCap)}</div>
            ${
              vec?.byModel && vec.byModel.length > 0
                ? `<div class="stat-rows">${vec.byModel
                    .slice(0, 3)
                    .map(
                      (m) => `<div class="stat-row"><span>${esc(m.model || '未知模型')}</span><span class="stat-rowval">${m.count}</span></div>`
                    )
                    .join('')}</div>`
                : ''
            }
          </div>
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">Markdown 镜像</div>
            <div class="status-num">${mirNum}</div>
            <div class="stat-rows">
              ${mir?.dirty ? `<div class="stat-row"><span>有未落盘改动</span><span class="stat-rowval">是</span></div>` : ''}
              ${mirErrText ? `<div class="stat-row"><span>最近错误</span><span class="stat-rowval">${esc(mirErrText)}</span></div>` : ''}
              <div class="stat-row"><span>上次尝试</span><span class="stat-rowval">${mir?.last_attempt ? esc(fmtRelTime(mir.last_attempt)) : '—'}</span></div>
              <div class="stat-row"><span>上次成功</span><span class="stat-rowval">${mir?.success_at ? esc(fmtRelTime(mir.success_at)) : '—'}</span></div>
            </div>
            <div class="mneme-statfoot">记忆条目在磁盘上的 Markdown 副本同步状态</div>
          </div>
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">库体积</div>
            <div class="status-num ${capWarn ? 'mneme-statusnum--warn' : ''}">${esc(formatBytes(cap?.file_bytes ?? null))}</div>
            <div class="stat-rows">
              <div class="stat-row"><span>活跃条目</span><span class="stat-rowval">${(cap?.active_rows ?? c.active).toLocaleString()}</span></div>
              <div class="stat-row"><span>归档条目</span><span class="stat-rowval">${(cap?.archived_rows ?? c.archived).toLocaleString()}${cap?.archived_ratio != null ? ` (${capPct(cap.archived_ratio)})` : ''}</span></div>
              <div class="stat-row"><span>可回收（空闲页）</span><span class="stat-rowval">${esc(formatBytes(cap?.freelist_bytes ?? 0))}</span></div>
              ${capChecksWarn
                .map((chk) => {
                  const lbl =
                    chk.key === 'db_size' ? '库体积过线' : chk.key === 'archived_rows' ? '归档条数过线' : '归档占比过线';
                  const val =
                    chk.key === 'db_size'
                      ? `${formatBytes(chk.value_bytes)} / ${formatBytes(chk.threshold_bytes)}`
                      : chk.key === 'archived_rows'
                        ? `${(chk.value ?? 0).toLocaleString()} / ${(chk.threshold ?? 0).toLocaleString()}`
                        : `${capPct(chk.value ?? 0)} / ${capPct(chk.threshold ?? 0)}`;
                  return `<div class="stat-row mneme-statrow--warn"><span>${lbl}</span><span class="stat-rowval">${esc(val)}</span></div>`;
                })
                .join('')}
            </div>
            <div class="mneme-statfoot">超限先跑维护卡的无损回收，真删由人确认</div>
          </div>
        </div>

        <div class="mneme-statushead" style="margin-top:16px;">后台运转</div>
        <div class="mneme-statusgrid">
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">最近巩固</div>
            <div class="status-num">${esc(dreamNum)}</div>
            <div class="status-cap">${esc(dreamCap)}</div>
          </div>
          <div class="status-card">
            <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">热度分布</div>
            ${
              hd.sample > 0
                ? `<div class="mneme-heatbar">
                     <span class="mneme-heatbar-seg mneme-heatbar--hot" style="flex-grow:${hd.hot}"></span>
                     <span class="mneme-heatbar-seg mneme-heatbar--warm" style="flex-grow:${hd.warm}"></span>
                     <span class="mneme-heatbar-seg mneme-heatbar--cold" style="flex-grow:${hd.cold}"></span>
                   </div>`
                : ''
            }
            <div class="stat-rows">
              <div class="stat-row"><span style="display:flex;align-items:center;gap:6px;"><span class="mneme-heatdot mneme-heatdot--hot"></span>热门（≥66%）</span><span class="stat-rowval">${hd.hot}</span></div>
              <div class="stat-row"><span style="display:flex;align-items:center;gap:6px;"><span class="mneme-heatdot mneme-heatdot--warm"></span>温热（33–66%）</span><span class="stat-rowval">${hd.warm}</span></div>
              <div class="stat-row"><span style="display:flex;align-items:center;gap:6px;"><span class="mneme-heatdot mneme-heatdot--cold"></span>冷却（&lt;33%）</span><span class="stat-rowval">${hd.cold}</span></div>
            </div>
            <div class="mneme-statfoot">按最近 ${hd.sample} 条采样</div>
          </div>
          ${
            recallHasData && rs
              ? `<div class="status-card">
                   <div class="status-cap" style="margin-top:0;font-weight:600;color:var(--fg);">记忆复用</div>
                   <div class="status-num">${esc(recallRate)}</div>
                   <div class="stat-rows">
                     <div class="stat-row"><span>僵尸记忆</span><span class="stat-rowval">${rs.zombieCount} / ${rs.activeCount}</span></div>
                     <div class="stat-row"><span>豁免</span><span class="stat-rowval">${rs.exemptCount}</span></div>
                     <div class="stat-row"><span>30 天回执</span><span class="stat-rowval">${rs.runsScanned}</span></div>
                     ${
                       rs.injectRuns > 0
                         ? `<div class="stat-row"><span>注入</span><span class="stat-rowval">${rs.injectRuns} 轮 · ${rs.injectedCount} 条 · 槽位 ${rs.slotFillRate == null ? '—' : Math.round(rs.slotFillRate * 100)}%</span></div>`
                         : ''
                     }
                     ${
                       rs.archive.total > 0
                         ? `<div class="stat-row"><span>归档</span><span class="stat-rowval">${rs.archive.total} 行 · +${rs.archive.perDay}/天 · 可压掉 ${rs.archive.compressibleRows}</span></div>`
                         : ''
                     }
                   </div>
                   ${recallTop ? `<div class="mneme-statfoot">常被召回: ${esc(recallTop)}</div>` : ''}
                 </div>`
              : ''
          }
        </div>
      </details>

      <div class="mneme-statushead">维护</div>
      <div class="mneme-statusgrid">
        <div class="status-card mneme-statuscard--wide">
          <h3 class="mneme-xcolhead">存储回收</h3>
          <div class="status-num">${esc(formatBytes(maintSize.before_bytes))}</div>
          <div class="stat-rows">
            <div class="stat-row"><span>空闲页可立刻回收</span><span class="stat-rowval">${esc(formatBytes(maintSize.freelist_bytes))} · ${maintSize.freelist_pages}</span></div>
            <div class="stat-row"><span>待清理输入快照</span><span class="stat-rowval">${maintPlanned.dream_run_inputs}</span></div>
            <div class="stat-row"><span>待清理归档向量</span><span class="stat-rowval">${maintPlanned.archived_embeddings}</span></div>
            ${maintPlanned.distill_records > 0 ? `<div class="stat-row"><span>待清理蒸馏原文</span><span class="stat-rowval">${maintPlanned.distill_records}</span></div>` : ''}
            <div class="stat-row"><span>保留窗口</span><span class="stat-rowval">${maintReport?.olderThanDays ?? 7} 天</span></div>
          </div>
          <div class="mneme-maintrow">
            <span class="mneme-maintlbl">保留窗口（天）</span>
            <input class="input mneme-maint-input" id="maint-days-input" inputmode="numeric" value="${esc(state.statusMaintDays)}" ${state.statusMaintArmed || state.statusMaintRunning ? 'disabled' : ''} />
            <button type="button" class="btn-secondary" id="maint-estimate-btn" ${state.statusMaintArmed || state.statusMaintRunning || state.statusMaintEstimating ? 'disabled' : ''}>${state.statusMaintEstimating ? '估算中…' : '重新估算'}</button>
          </div>
          <label class="mneme-maintcheck">
            <input type="checkbox" id="maint-vacuum-check" ${state.statusMaintVacuum ? 'checked' : ''} ${state.statusMaintArmed || state.statusMaintRunning ? 'disabled' : ''} />
            <span>同时 VACUUM</span>
          </label>
          <div class="status-cap" style="font-size:12px;">VACUUM 会短暂独占数据库，期间其它读写要等待；不做也不影响清理结果。</div>
          ${maintStale && !state.statusMaintEstimating ? `<div class="status-cap" id="maint-stale-msg" style="color:var(--pin);font-size:12px;">窗口已改动：先点「重新估算」再执行，否则执行的是上一次估算的数字。</div>` : ''}
          ${state.statusMaintError ? `<div class="status-cap" style="color:var(--danger);font-size:12px;">${esc(state.statusMaintError)}</div>` : ''}
          ${
            state.statusMaintArmed
              ? `<div class="mneme-maintwarn">
                   <div style="font-weight:600;">将清理 ${maintPlanned.dream_run_inputs} 行输入快照与 ${maintPlanned.archived_embeddings} 行归档向量，且不可逆。</div>
                   <div class="status-cap" style="font-size:12px;">保留窗口 ${maintReport?.olderThanDays ?? 7} 天 · ${state.statusMaintVacuum ? '同时 VACUUM' : '未 VACUUM'}</div>
                 </div>
                 <div class="mneme-maintrow">
                   <button type="button" class="btn mneme-btndangerconfirm" id="maint-confirm-btn" ${state.statusMaintRunning ? 'disabled' : ''}>${state.statusMaintRunning ? '执行中…' : '确认执行（不可逆）'}</button>
                   <button type="button" class="btn-secondary" id="maint-cancel-btn" ${state.statusMaintRunning ? 'disabled' : ''}>取消</button>
                 </div>`
              : `<div class="mneme-maintrow">
                   <button type="button" class="btn-secondary mneme-btndanger" id="maint-arm-btn" ${state.statusMaintRunning || state.statusMaintEstimating || maintStale ? 'disabled' : ''}>执行回收</button>
                 </div>`
          }
          ${
            maintRes
              ? `<div class="mneme-maintresult">
                   <div style="font-weight:600;margin-bottom:6px;color:${maintRes.vacuum?.error ? 'var(--pin)' : 'var(--success)'};">${maintRes.vacuum?.error ? 'VACUUM 失败' : '回收已完成'}</div>
                   <div class="stat-rows">
                     <div class="stat-row"><span>已清理输入快照</span><span class="stat-rowval">${maintRes.cleared.dream_run_inputs}</span></div>
                     <div class="stat-row"><span>已清理归档向量</span><span class="stat-rowval">${maintRes.cleared.archived_embeddings}</span></div>
                     <div class="stat-row"><span>体积（前 → 后）</span><span class="stat-rowval">${esc(formatBytes(maintRes.size.before_bytes))} → ${esc(formatBytes(maintRes.size.after_bytes))}</span></div>
                     <div class="stat-row"><span>实际释放</span><span class="stat-rowval">${esc(formatBytes(maintFreed))}</span></div>
                     <div class="stat-row"><span>审计回执</span><span class="stat-rowval">${maintRes.receipt == null ? '未记录' : String(maintRes.receipt)}</span></div>
                     <div class="stat-row"><span>耗时</span><span class="stat-rowval">${maintRes.duration_ms} ms</span></div>
                   </div>
                 </div>`
              : ''
          }
        </div>

        <div class="status-card mneme-statuscard--wide">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <h3 class="mneme-xcolhead" style="margin:0;">做梦巩固 · 离线接管</h3>
            <span class="mneme-dreampill ${dtDshOn ? 'mneme-dreampill--dsh' : 'mneme-dreampill--agy'}">
              ${dtDshOn ? 'DSH 运行中 · DSH 托管' : 'DSH 已关闭 · Antigravity 接管'}
            </span>
          </div>
          <div class="status-num" style="margin-top:8px;">${esc(dreamNum)}</div>
          <div class="stat-rows">
            <div class="stat-row"><span>接管模型</span><span class="stat-rowval">${esc(dt?.model || 'magpie/group/gemini')}</span></div>
            <div class="stat-row"><span>巡检周期</span><span class="stat-rowval">每 15 分钟（仅 DSH 关闭时）</span></div>
            <div class="stat-row"><span>待巩固增量</span><span class="stat-rowval">+${(dt?.deltaCount ?? 0).toLocaleString()} / ${dt?.thresholdCount ?? 10} 条 · +${(dt?.deltaChars ?? 0).toLocaleString()} / ${(dt?.thresholdChars ?? 5000).toLocaleString()} 字</span></div>
            <div class="stat-row"><span>上次巩固</span><span class="stat-rowval">${esc(dreamCap)}</span></div>
          </div>
          <div class="status-cap" style="font-size:12px;">
            ${
              dtDshOn
                ? '检测到 DSH NEXT 正在运行，由 DSH 统一执行做梦整理，避免双写冲突。'
                : dt?.gatewayConfigured === false
                  ? '未检测到做梦模型密钥（MNEME_DREAM_API_KEY / OPENAI_API_KEY / MAGPIE_GATEWAY_KEY 或 ~/.dsh/.env），无法调用网关。'
                  : `DSH 关闭期间，达到阈值将自动用 ${esc(dt?.model || 'group/gemini')} 巩固记忆与总览摘要；也可手动立即触发。`
            }
          </div>
          ${state.statusDreamError ? `<div class="status-cap" style="color:var(--danger);font-size:12px;">${esc(state.statusDreamError)}</div>` : ''}
          <div class="mneme-maintrow">
            <button type="button" class="btn-secondary" id="dream-run-now-btn" ${dtRunning || dtDshOn || dt?.gatewayConfigured === false ? 'disabled' : ''}>
              ${dtRunning ? '做梦巩固中…' : dtDshOn ? 'DSH 托管中' : '立即做梦巩固'}
            </button>
          </div>
          ${
            dtLast
              ? `<div class="mneme-maintresult">
                   <div style="font-weight:600;margin-bottom:4px;color:${dtLast.ok ? 'var(--success)' : dtLast.skipped ? 'var(--muted)' : 'var(--danger)'};">
                     ${esc(dtLast.message || (dtLast.ok ? '最近接管已完成' : '最近接管未成功'))}
                   </div>
                   <div class="stat-rows">
                     ${dtLast.finishedAt ? `<div class="stat-row"><span>完成时间</span><span class="stat-rowval">${esc(fmtRelTime(dtLast.finishedAt))}</span></div>` : ''}
                     ${dtLast.applied != null ? `<div class="stat-row"><span>应用决策 / 冻结冲突</span><span class="stat-rowval">${dtLast.applied} / ${dtLast.frozen ?? 0}</span></div>` : ''}
                     ${dtLast.durationMs != null ? `<div class="stat-row"><span>耗时</span><span class="stat-rowval">${(dtLast.durationMs / 1000).toFixed(1)} s</span></div>` : ''}
                   </div>
                 </div>`
              : ''
          }
        </div>
      </div>

      <div class="mneme-conflictq" style="max-width:1000px;margin:20px auto 0;">
        <div class="mneme-conflictq-head">
          <span class="mneme-xcolhead" style="margin:0;">待确认冲突 (${cq.total})</span>
          ${cqHidden > 0 ? `<span class="mneme-conflictq-truncated">已显示 ${cqItems.length}/${cq.total}（按相似度从高到低）</span>` : ''}
          <button type="button" class="foot-btn" style="margin-left:auto;" id="status-refresh-conflicts">刷新队列</button>
        </div>
        ${
          cqItems.length === 0
            ? `<div class="mneme-conflict-empty">
                 <div class="mneme-conflict-empty-title">暂无待确认冲突</div>
                 <div class="mneme-conflict-empty-body">当巩固发现两条互相矛盾或高度相似的记忆时，会先冻结在这里等你裁决，不会自动修改。裁决前双方都不参与注入。</div>
               </div>`
            : cqItems
                .map((it) => {
                  const sim = typeof it.similarity === 'number' && it.similarity >= 0 && it.similarity <= 1 ? it.similarity : null;
                  const open = state.statusConflictOpenIds.has(it.id);
                  const aText = it.memory_a?.content || '';
                  const bText = it.memory_b?.content || '';
                  const diff = sim === null && !it.memory_a?.missing && !it.memory_b?.missing ? wordDiff(aText, bText) : null;
                  return `
                    <div class="mneme-conflict-item">
                      ${it.reason ? `<div class="mneme-conflict-reason">原因: ${esc(it.reason)}</div>` : ''}
                      ${
                        sim !== null
                          ? `<div class="mneme-conflict-simrow">
                               <span>相似度</span>
                               <span class="mneme-conflict-simbar"><span class="mneme-conflict-simfill" style="width:${Math.round(sim * 100)}%"></span></span>
                               <span>${Math.round(sim * 100)}%</span>
                             </div>`
                          : ''
                      }
                      <div class="mneme-conflict-pair">
                        ${renderConflictSide(it.memory_a, 'A 方', 'mneme-conflict-side--a', diff, 'a', open, it.id)}
                        ${renderConflictSide(it.memory_b, 'B 方', 'mneme-conflict-side--b', diff, 'b', open, it.id)}
                      </div>
                      <div class="mneme-conflict-actions">
                        <span class="mneme-conflict-hint">确认后：保留方正文追加已否决注记，另一方归档。</span>
                        <button type="button" class="foot-btn" data-conflict-toggle="${esc(it.id)}">${open ? '收起全文' : '展开全文'}</button>
                        <button type="button" class="mneme-conflict-primary" data-conflict-resolve="${esc(it.id)}|a|1" ${state.statusConflictBusy ? 'disabled' : ''}>保留 A</button>
                        <button type="button" class="mneme-conflict-primary" data-conflict-resolve="${esc(it.id)}|b|1" ${state.statusConflictBusy ? 'disabled' : ''}>保留 B</button>
                        <button type="button" class="foot-btn" data-conflict-resolve="${esc(it.id)}||0" ${state.statusConflictBusy ? 'disabled' : ''}>仅标记已处理</button>
                      </div>
                    </div>`;
                })
                .join('')
        }
      </div>

      ${
        ledger && ledger.total > 0
          ? `<div class="status-card" style="max-width:1000px;margin:12px auto 0;">
               <div class="mneme-xcolhead">矛盾账本（分诊 · 只读）</div>
               <div class="status-cap" style="margin-bottom:8px;">
                 分诊分布：近重复 ${ledger.counts?.dup ?? 0} · 跨作用域 ${ledger.counts?.['cross-scope-dup'] ?? 0} · 时序演进 ${ledger.counts?.evolution ?? 0} · 真矛盾 ${ledger.counts?.conflict ?? 0} · 累计 ${ledger.total}
               </div>
               <div class="mneme-conflictq">
                 ${(ledger.items || [])
                   .map((r) => {
                     const tierLbl =
                       r.tier === 'dup'
                         ? '近重复'
                         : r.tier === 'cross-scope-dup'
                           ? '跨作用域'
                           : r.tier === 'evolution'
                             ? '时序演进'
                             : '真矛盾';
                     return `<div class="mneme-conflict-item"><div class="mneme-conflict-reason">${tierLbl} · 状态: ${esc(r.status)} · ${esc(String(r.first_seen_at || '').slice(0, 10))}</div></div>`;
                   })
                   .join('')}
               </div>
             </div>`
          : ''
      }

      <div class="mneme-wbhead">工作动态</div>
      ${
        wb.feed.length === 0
          ? `<div class="status-cap" style="max-width:1000px;margin:0 auto;">还没有后台活动：对话结束后会自动提炼记忆</div>`
          : `<div class="mneme-wblist">
               ${wb.feed
                 .map((row) => {
                   const trigLbl = row.triggerSource === 'autoDream' ? '记忆巩固' : '总结提炼';
                   const stLbl = row.status === 'error' ? '失败' : row.status === 'skipped' ? '跳过' : '成功';
                   const parts = [fmtRelTime(row.timestamp)];
                   if (row.depositedCount > 0) parts.push(`沉淀 ${row.depositedCount} 条记忆`);
                   if (row.totalTokens > 0) parts.push(`${row.totalTokens.toLocaleString()} tokens`);
                   if (row.errorMessage) parts.push(row.errorMessage);
                   return `
                     <div class="mneme-wbrow">
                       <span class="${row.status === 'error' ? 'mneme-wbdot mneme-wbdot--err' : 'mneme-wbdot'}"></span>
                       <div class="mneme-wbmain">
                         <div class="mneme-wbtitle">${trigLbl} · ${stLbl}</div>
                         <div class="mneme-wbsub">${esc(parts.join(' · '))}</div>
                       </div>
                     </div>`;
                 })
                 .join('')}
             </div>`
      }

      ${
        wb.depositedTotal > 0
          ? `<div class="mneme-wbhead">
               <span>沉淀的记忆（${wb.depositedTotal}）</span>
               ${wb.depositedTotal > wb.deposited.length ? `<button type="button" class="foot-btn" data-wb-browse="deposited">查看全部</button>` : ''}
             </div>
             <div class="mneme-wblist">
               ${wb.deposited
                 .map(
                   (m) => `
                   <div class="mneme-wbmemo">
                     <span class="dot" style="background:${typeDotColor(m.type)};margin:0;"></span>
                     <div class="mneme-wbmemo-main">
                       <div class="mneme-wbtitle">${esc(m.title)}</div>
                       <div class="mneme-wbsub">${esc(typeLabel(m.type))} · ${esc(fmtRelTime(m.updatedAt || m.createdAt))}</div>
                     </div>
                   </div>`
                 )
                 .join('')}
             </div>`
          : ''
      }

      <div class="mneme-wbhead">
        <span>已归档的记忆（${wb.archivedTotal}）</span>
        ${wb.archivedTotal > wb.archived.length ? `<button type="button" class="foot-btn" data-wb-browse="archived">查看全部</button>` : ''}
      </div>
      ${
        wb.archived.length === 0
          ? `<div class="status-cap" style="max-width:1000px;margin:0 auto;">没有归档的记忆</div>`
          : `<div class="mneme-wblist">
               ${wb.archived
                 .map(
                   (m) => `
                   <div class="mneme-wbmemo">
                     <span class="dot" style="background:${typeDotColor(m.type)};margin:0;"></span>
                     <div class="mneme-wbmemo-main">
                       <div class="mneme-wbtitle">${esc(m.title)}</div>
                       <div class="mneme-wbsub">${esc(typeLabel(m.type))} · ${esc(fmtRelTime(m.updatedAt || m.createdAt))}</div>
                     </div>
                     <button type="button" class="btn-secondary" style="padding:3px 10px;font-size:12px;" data-wb-restore="${esc(m.id)}" ${state.statusRestoringId === m.id ? 'disabled' : ''}>恢复</button>
                   </div>`
                 )
                 .join('')}
             </div>`
      }
    </div>
  `;
}

function renderMnemePersonaView(): string {
  const p = state.personaData;
  if (!p) return `<div class="empty">正在加载人格卡…</div>`;
  return `
    <div class="persona-wrap">
      <div class="persona-head">
        <span class="persona-title">人格设定</span>
      </div>
      <div class="persona-body">
        <div class="persona-col">
          <button type="button" class="persona-pick persona-pick--on">${esc(p.name || '默认人格')}</button>
          <div class="persona-note">与 DSH 共用同一份人格配置</div>
        </div>
        <form id="persona-form" class="persona-sheet">
          <label class="persona-label">名称 / 称呼</label>
          <input name="name" class="input" value="${esc(p.name || '')}" placeholder="例如：seven" />
          <label class="persona-label">性格特征</label>
          <textarea name="personality" class="textarea" rows="3" placeholder="描述用户的性格、沟通偏好等...">${esc(p.personality || '')}</textarea>
          <label class="persona-label">回复风格</label>
          <textarea name="replyStyle" class="textarea" rows="2" placeholder="期望的回复语气与风格...">${esc(p.replyStyle || '')}</textarea>
          <label class="persona-label">背景场景</label>
          <textarea name="scenario" class="textarea" rows="2" placeholder="常用工作场景或上下文...">${esc(p.scenario || '')}</textarea>
          <label class="check-row">
            <input type="checkbox" name="enabled" ${p.enabled !== false ? 'checked' : ''} />
            <span>启用人格卡注入</span>
          </label>
          <div class="form-actions">
            <button type="submit" class="diary-btn diary-btn--primary">保存人格卡</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderMnemeSettingsView(): string {
  const st = state.settingsData;
  if (!st) return `<div class="empty">正在加载设置…</div>`;
  if (!st.ok) return `<div class="empty error-box">${esc(st.error || '加载失败')}</div>`;
  return `
    <div class="set-wrap">
      <div class="set-inner">
        <div class="set-grouphead">注入规则</div>
        <div class="set-card">
          <div class="set-title">永久规则 (${st.rules.length})</div>
          <div class="set-desc">每轮注入上下文时附带的用户规则，修改后立即生效。</div>
          <div>
            ${st.rules
              .map(
                (r, idx) => `<div class="set-row">
                  <span class="set-idx">${idx + 1}</span>
                  <span class="set-ruletext">${esc(r)}</span>
                  <button class="set-del" data-del-rule="${idx}" title="移除">×</button>
                </div>`
              )
              .join('')}
          </div>
          <form id="add-rule-form" class="controls" style="margin-top:10px;">
            <input name="rule" class="input" placeholder="新增一条永久规则…" required />
            <button type="submit" class="btn">添加规则</button>
          </form>
        </div>

        <div class="set-grouphead">连接与运行时</div>
        <div class="set-card">
          <div class="set-title">本地存储与外部 API</div>
          <div class="stat-rows">
            <div class="stat-row"><span>SQLite 数据库</span><span class="stat-rowval">${esc(st.dbPath || '')}</span></div>
            <div class="stat-row"><span>External API</span><span class="stat-rowval">${esc(st.externalApi?.host || '127.0.0.1')}:${st.externalApi?.port || 8790} (${st.externalApi?.hasToken ? 'Token 已配置' : '无 Token'})</span></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderDiaryMarkdown(md: string): string {
  const lines = String(md || '').split(/\r?\n/);
  const out: string[] = [];
  let inList = false;

  const inline = (s: string) =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code class="diary-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (/^###\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h4 class="diary-h3">${inline(line.replace(/^###\s+/, ''))}</h4>`);
    } else if (/^##\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3 class="diary-h2">${inline(line.replace(/^##\s+/, ''))}</h3>`);
    } else if (/^#\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2 class="diary-h1">${inline(line.replace(/^#\s+/, ''))}</h2>`);
    } else if (/^>\s?/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<blockquote class="diary-quote">${inline(line.replace(/^>\s?/, ''))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul class="diary-ul">');
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (/^---+$/.test(line.trim())) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push('<hr class="diary-hr" />');
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p class="diary-p">${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('');
}

function renderMnemeDiaryView(): string {
  const buckets = state.diaryBuckets;
  const takeover = state.diaryTakeover;
  const writing = state.diaryWriting || Boolean(takeover?.running);
  const dshOn = Boolean(takeover?.dshRunning);
  const writeLabel = writing ? '正在撰写...' : takeover?.todayWritten ? '补记一篇' : '写今日日记';
  const statusHint = dshOn
    ? 'DSH 托管中'
    : takeover?.diaryEnabled === false
      ? '自动生成已关（可手动）'
      : takeover?.todayWritten
        ? '今日已写'
        : '今日待写';

  if (state.diaryLoading && buckets.length === 0) {
    return `<div class="empty">正在加载 Mneme 日记本...</div>`;
  }
  if (buckets.length === 0) {
    return `
      <div class="diary-wrap">
        <div class="diary-head">
          ${dshTabIcon('diary')}
          <span class="diary-title">日记本</span>
          <span class="muted" style="margin-left:8px;font-size:12px;">${esc(statusHint)}</span>
          <span class="diary-spacer"></span>
          <button type="button" class="diary-btn diary-btn--primary" id="run-diary-btn" ${writing || dshOn ? 'disabled' : ''}>${esc(writeLabel)}</button>
        </div>
        <div class="empty">暂无日记记录（~/.dsh/memory/diaries 为空）</div>
      </div>`;
  }

  const activeBucket = buckets.find((b) => b.key === state.selectedDiaryBucket) || buckets[0];
  const bucketLabel = (b: DiaryBucket) => {
    if (b.key.startsWith('agents/')) {
      return b.persona ? `${b.persona} (${b.agentId})` : `Agent · ${b.agentId}`;
    }
    return b.project || b.key;
  };

  const entry = state.diaryEntry;
  const paperMode = state.diaryPaper || 'grid';
  const paperLabels: Array<{ key: 'plain' | 'ruled' | 'grid'; label: string }> = [
    { key: 'plain', label: '素纸' },
    { key: 'ruled', label: '横线' },
    { key: 'grid', label: '点阵' },
  ];

  return `
    <div class="diary-wrap">
      <div class="diary-head">
        ${dshTabIcon('diary')}
        <span class="diary-title">日记本</span>
        <span class="muted" style="margin-left:8px;font-size:12px;" title="${esc(takeover?.model || '')}">${esc(statusHint)}</span>
        <span class="diary-spacer"></span>
        <div class="diary-books" role="group" aria-label="纸面样式">
          ${paperLabels
            .map(
              (p) =>
                `<button type="button" class="diary-book ${paperMode === p.key ? 'diary-book--on' : ''}" data-diary-paper="${p.key}">${p.label}</button>`
            )
            .join('')}
        </div>
        <button type="button" class="diary-btn diary-btn--primary" id="run-diary-btn" ${writing || dshOn ? 'disabled' : ''} title="${dshOn ? 'DSH NEXT 运行中，由 DSH 统一写日记' : '使用当天记忆生成或补记今日日记'}">${esc(writeLabel)}</button>
        ${entry?.ok ? '<button type="button" class="diary-btn" id="copy-diary-btn">复制全文</button>' : ''}
      </div>

      <div class="diary-nav">
        ${buckets
          .map(
            (b) =>
              `<button type="button" class="diary-agent ${activeBucket.key === b.key ? 'diary-agent--on' : ''}" data-diary-bucket="${esc(b.key)}" title="共 ${b.count} 篇">${esc(bucketLabel(b))}</button>`
          )
          .join('')}
      </div>

      <div class="diary-meta">
        <span>共 ${activeBucket.entries.length} 篇</span>
        ${state.selectedDiaryDate ? `<span>· ${esc(state.selectedDiaryDate)}</span>` : ''}
      </div>

      <div class="diary-body">
        <div class="diary-list">
          ${activeBucket.entries
            .map(
              (e) =>
                `<button type="button" class="diary-day ${state.selectedDiaryDate === e.date ? 'diary-day--on' : ''}" data-diary-date="${esc(e.date)}">${esc(e.date)}</button>`
            )
            .join('')}
        </div>

        <div class="diary-paper diary-paper--${paperMode}">
          <div class="diary-paperhead">
            <span class="diary-papername">${esc(bucketLabel(activeBucket))}</span>
            <span class="diary-paperdate">${esc(entry?.date || state.selectedDiaryDate || '')}</span>
          </div>
          ${
            state.diaryLoading && !entry
              ? `<div class="diary-empty">正在读取日记正文...</div>`
              : !entry || !entry.ok
                ? `<div class="diary-empty">${esc(entry?.error || '从左侧选择一篇日记查看')}</div>`
                : `<div class="diary-text">${renderDiaryMarkdown(entry.body || entry.raw || '')}</div>`
          }
        </div>
      </div>
    </div>
  `;
}

const EMOTION_SLOTS: Record<string, number> = {
  '开心': 1, '高兴': 1, '喜悦': 1, '快乐': 1, '安心': 1, '满足': 1, '肯定': 1, '认可': 1,
  happy: 1, joy: 1, glad: 1, content: 1,
  '期待': 2, '兴奋': 2, '感动': 2, '感激': 2, '感谢': 2, '自豪': 2,
  excited: 2, grateful: 2, hopeful: 2, moved: 2, proud: 2,
  '好奇': 3, '平静': 3, '释然': 3, '踏实': 3, '专注': 3,
  curious: 3, calm: 3, relieved: 3, reassured: 3, focused: 3,
  '紧张': 4, '不安': 4, '焦虑': 4, '担心': 4, '忐忑': 4, '压力': 4,
  anxious: 4, worried: 4, nervous: 4, stressed: 4,
  '失落': 5, '沮丧': 5, '失望': 5, '委屈': 5, '烦躁': 5, '生气': 5, '恼火': 5, '不满': 5,
  sad: 5, frustrated: 5, disappointed: 5, angry: 5, upset: 5,
};

function emotionSlot(word: string): number {
  const w = String(word || '').trim().toLowerCase();
  if (EMOTION_SLOTS[w]) return EMOTION_SLOTS[w];
  let hash = 0;
  for (const ch of w) hash = (hash * 31 + (ch.codePointAt(0) || 0)) >>> 0;
  return (hash % 5) + 1;
}

const TAB_ICON_PATHS: Record<MnemeSubView, string> = {
  memory: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  entity: '<path d="m10.586 5.414-5.172 5.172"/><path d="m18.586 13.414-5.172 5.172"/><path d="M6 12h12"/><circle cx="12" cy="20" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="20" cy="12" r="2"/><circle cx="4" cy="12" r="2"/>',
  status: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  persona: '<path d="M12 3a7 7 0 0 0-7 7c0 4 3 5 3 8h8c0-3 3-4 3-8a7 7 0 0 0-7-7z"/><path d="M10 11h.01"/><path d="M14 11h.01"/><path d="M9.5 15c1.6 1 3.4 1 5 0"/>',
  affective: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  diary: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
  settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
};

const EXTRA_ICONS: Record<string, string> = {
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
};

function dshIcon(name: string, size = 14): string {
  const p = EXTRA_ICONS[name] || TAB_ICON_PATHS[name as MnemeSubView] || '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

function dshTabIcon(view: MnemeSubView): string {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICON_PATHS[view]}</svg>`;
}

function renderMnemeAffectiveView(): string {
  const opLabels: Record<string, string> = {
    rename: '改词',
    archive: '归档',
    restore: '恢复',
    promote: '升为倾向',
    demote: '降回场合',
  };
  const valenceLabels: Record<string, string> = {
    positive: '正',
    negative: '负',
    neutral: '中性',
  };

  const renderRow = (it: AffectiveGroup, i: number) => {
    const isTrait = it.attribution === 'trait';
    const slot = emotionSlot(it.emotion);
    const rowKey = `${it.personId}-${it.targetId}-${it.emotion}-${it.attribution}-${i}`;
    const bits: string[] = [];
    if (isTrait) {
      const n = it.traitSessionCount ?? it.sessionCount;
      if (typeof n === 'number') bits.push(`跨 ${n} 个独立会话`);
    } else if (typeof it.sessionCount === 'number' && it.sessionCount > 1) {
      bits.push(`跨 ${it.sessionCount} 个独立会话`);
    }
    if (it.evidenceCount > 0) bits.push(`${it.evidenceCount} 条证据`);
    if (it.firstSeen && it.firstSeen !== it.lastSeen) bits.push(`首次 ${fmtRelTime(it.firstSeen)}`);
    if (it.lastSeen) bits.push(`最近 ${fmtRelTime(it.lastSeen)}`);
    if (it.valence && valenceLabels[it.valence]) bits.push(`向性 ${valenceLabels[it.valence]}`);
    if (Array.isArray(it.originals) && it.originals.some((w) => w !== it.emotion)) {
      bits.push(`也叫 ${it.originals.join(' · ')}`);
    }

    const renamingThis = state.affectiveRenamingKey === rowKey;
    const busyThis = state.affectiveApplyBusy === rowKey;
    const edgeIdsAttr = esc(JSON.stringify(it.edgeIds));

    return `
      <div class="affective-row ${isTrait ? 'affective-row--trait' : ''}">
        <div class="affective-main">
          <span class="affective-person">${esc(it.person || '?')}</span>
          <span class="affective-arrow">·</span>
          <span class="affective-emotion affective-emotion--a${slot}">${esc(it.emotion)}</span>
          <span class="affective-arrow">·</span>
          <span class="affective-target">${esc(it.target || '?')}</span>
          ${it.downgradedFrom === 'trait' ? '<span class="affective-emotion affective-flag">倾向判断未通过校验，按场合记录</span>' : ''}
        </div>
        ${bits.length ? `<div class="affective-meta">${esc(bits.join(' · '))}</div>` : ''}
        ${it.why ? `<div class="affective-why" title="${esc(it.why)}" tabindex="0">${esc(it.why)}</div>` : ''}
        <div class="affective-actions">
          ${
            busyThis
              ? '<span class="affective-note">处理中…</span>'
              : renamingThis
              ? `<input id="affective-rename-input" class="input" style="height:28px;font-size:12px;" placeholder="改成哪个词？" value="${esc(state.affectiveRenamingValue)}" />
                 <button type="button" class="btn affective-btn" data-aff-rename-confirm="${esc(rowKey)}" data-aff-edges='${edgeIdsAttr}'>✓</button>
                 <button type="button" class="btn affective-btn" id="affective-rename-cancel">×</button>`
              : `<button type="button" class="btn affective-btn" data-aff-rename-start="${esc(rowKey)}" data-aff-emotion="${esc(it.emotion)}">✎ 改词</button>
                 <button type="button" class="btn affective-btn" data-aff-op="archive" data-aff-key="${esc(rowKey)}" data-aff-edges='${edgeIdsAttr}'>归档</button>
                 ${
                   isTrait
                     ? it.promotedToTrait
                       ? `<button type="button" class="btn affective-btn" data-aff-op="demote" data-aff-key="${esc(rowKey)}" data-aff-edges='${edgeIdsAttr}'>降回场合</button>`
                       : ''
                     : `<button type="button" class="btn affective-btn" data-aff-op="promote" data-aff-key="${esc(rowKey)}" data-aff-edges='${edgeIdsAttr}'>升为倾向</button>`
                 }`
          }
        </div>
      </div>
    `;
  };

  const traitRows = state.affectiveItems
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it.attribution === 'trait')
    .map(({ it, i }) => renderRow(it, i));
  const occasionRows = state.affectiveItems
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it.attribution !== 'trait')
    .map(({ it, i }) => renderRow(it, i));

  const journalDelta = (j: AffectiveJournalItem) => {
    try {
      const before = j.before ? JSON.parse(j.before) : null;
      const after = j.after ? JSON.parse(j.after) : null;
      if (j.op === 'rename' && before?.emotion && after?.emotion && before.emotion !== after.emotion) {
        return `${before.emotion} → ${after.emotion}`;
      }
      if (j.op === 'promote') return before?.promotedToTrait ? '' : '一次场合 → 稳定倾向';
      if (j.op === 'demote') return before?.promotedToTrait ? '稳定倾向 → 一次场合' : '';
      if (j.op === 'archive') return before?.archivedAt ? '' : '活跃 → 已归档';
      if (j.op === 'restore') return before?.archivedAt ? '已归档 → 活跃' : '';
    } catch {
      return '';
    }
    return '';
  };

  const hasFilter = Boolean(state.affectivePerson || state.affectiveEmotion);

  return `
    <div class="affective-wrap">
      <div class="affective-head">
        <div class="affective-title">情绪归因</div>
        <div class="affective-sub">按「谁 · 什么情绪 · 对什么」汇总，稳定倾向与单独一次分开列。</div>
      </div>

      <div class="affective-filterbar">
        <input id="aff-filter-person" class="input" placeholder="按人过滤（名字）" value="${esc(state.affectivePersonDraft)}" />
        <input id="aff-filter-emotion" class="input" placeholder="按情绪词过滤" value="${esc(state.affectiveEmotionDraft)}" />
        ${hasFilter ? '<button type="button" class="btn" id="aff-filter-clear">清除过滤</button>' : ''}
      </div>
      ${
        hasFilter
          ? `<div class="affective-note">过滤中：${esc(
              [state.affectivePerson ? `person=${state.affectivePerson}` : '', state.affectiveEmotion ? `emotion=${state.affectiveEmotion}` : '']
                .filter(Boolean)
                .join(' · ')
            )}</div>`
          : ''
      }
      ${state.affectiveApplyError ? `<div class="affective-empty affective-empty--error">${esc(state.affectiveApplyError)}</div>` : ''}

      ${
        state.affectiveLoading
          ? '<div class="affective-empty">读取中…</div>'
          : state.affectiveError
          ? `<div class="affective-empty affective-empty--error">${esc(state.affectiveError)}<div class="affective-actions"><button type="button" class="btn" id="aff-retry-btn">重试</button></div></div>`
          : state.affectiveItems.length === 0
          ? `<div class="affective-empty affective-empty--hero">${dshTabIcon('affective')}<div>${hasFilter ? '没有匹配过滤条件的情绪边。清掉过滤再看看。' : '库里还没有情绪边。开了情感相位并跑过一轮夜间巩固，这里才会有内容。'}</div></div>`
          : `
            ${
              traitRows.length
                ? `<div class="affective-group">
                    <div class="affective-grouphead">稳定倾向 <span class="affective-groupcount">${traitRows.length}</span></div>
                    <div class="affective-list">${traitRows.join('')}</div>
                  </div>`
                : ''
            }
            ${
              occasionRows.length
                ? `<div class="affective-group">
                    <div class="affective-grouphead">一次场合 <span class="affective-groupcount">${occasionRows.length}</span></div>
                    <div class="affective-list">${occasionRows.join('')}</div>
                  </div>`
                : ''
            }
          `
      }

      ${state.affectiveSkippedEdges > 0 ? `<div class="affective-note">${state.affectiveSkippedEdges} 条边没有情绪名，未计入</div>` : ''}

      <div class="affective-foot">
        <div class="affective-actions">
          <button type="button" class="btn affective-btn" id="aff-arch-toggle">${
            state.affectiveArchOpen ? '收起归档区' : '归档区'
          }${state.affectiveArchivedEdges ? ` (${state.affectiveArchivedEdges})` : ''}</button>
        </div>
        ${
          state.affectiveArchOpen
            ? state.affectiveArchived === null
              ? '<div class="affective-note">读取中…</div>'
              : state.affectiveArchived.length === 0
              ? '<div class="affective-note">归档区是空的。</div>'
              : `<div class="affective-list">${state.affectiveArchived
                  .map(
                    (it, idx) => `
                  <div class="affective-row">
                    <div class="affective-main">
                      <span class="affective-person">${esc(it.person || '?')}</span>
                      <span class="affective-arrow">·</span>
                      <span class="affective-emotion affective-emotion--a${emotionSlot(it.emotion)}">${esc(it.emotion)}</span>
                      <span class="affective-arrow">·</span>
                      <span class="affective-target">${esc(it.target || '?')}</span>
                    </div>
                    <div class="affective-actions">
                      <button type="button" class="btn affective-btn" data-aff-op="restore" data-aff-key="arch-${idx}" data-aff-edges='${esc(JSON.stringify(it.edgeIds))}'>恢复</button>
                    </div>
                  </div>`
                  )
                  .join('')}</div>`
            : ''
        }
        <div class="affective-journal">
          <div class="affective-note">最近变更</div>
          ${
            state.affectiveJournal.length === 0
              ? '<div class="affective-note">还没有人工修正记录。</div>'
              : state.affectiveJournal
                  .map((j) => {
                    const delta = journalDelta(j);
                    return `<div class="affective-journalrow"><span>${esc(fmtRelTime(j.at))}</span><span>${esc(opLabels[j.op] || j.op)}</span>${delta ? `<span>${esc(delta)}</span>` : ''}</div>`;
                  })
                  .join('')
          }
        </div>
      </div>
    </div>
  `;
}

function renderMneme(): string {
  const subTabs: Array<{ key: MnemeSubView; label: string }> = [
    { key: 'memory', label: '记忆' },
    { key: 'entity', label: '实体' },
    { key: 'status', label: '状态' },
    { key: 'persona', label: '人格' },
    { key: 'affective', label: '情绪' },
    { key: 'diary', label: '日记本' },
    { key: 'settings', label: '设置' },
  ];

  let body = '';
  if (state.mnemeView === 'memory') body = renderMnemeMemoryView();
  else if (state.mnemeView === 'affective') body = renderMnemeAffectiveView();
  else if (state.mnemeView === 'diary') body = renderMnemeDiaryView();
  else if (state.mnemeView === 'entity') body = renderMnemeEntityView();
  else if (state.mnemeView === 'status') body = renderMnemeStatusView();
  else if (state.mnemeView === 'persona') body = renderMnemePersonaView();
  else body = renderMnemeSettingsView();

  return `
    <div class="dsh-topbar">
      <nav class="dsh-tabs" aria-label="Mneme 视图">
        ${subTabs
          .map(
            (t) =>
              `<button class="dsh-tab ${state.mnemeView === t.key ? 'active' : ''}" data-mneme-view="${t.key}">${dshTabIcon(t.key)}<span>${t.label}</span></button>`
          )
          .join('')}
      </nav>
      ${
        state.mnemeView === 'memory'
          ? `<div class="dsh-xtools"><div class="seg">
              <button class="${state.viewMode === 'cards' ? 'active' : ''}" data-view-mode="cards">卡片</button>
              <button class="${state.viewMode === 'timeline' ? 'active' : ''}" data-view-mode="timeline">时间线</button>
            </div></div>`
          : ''
      }
    </div>
    ${body}
  `;
}

function renderMagpie(): string {
  const { items, footer, error } = state.magpie;
  return `
    <div class="controls">
      <input id="search-input" class="input" type="search" placeholder="搜索 Magpie 记忆..." value="${esc(state.query)}" />
      <select id="scope-select" class="select">
        <option value="all" ${state.scope === 'all' ? 'selected' : ''}>全部</option>
        <option value="global" ${state.scope === 'global' ? 'selected' : ''}>全局</option>
        <option value="project" ${state.scope === 'project' ? 'selected' : ''}>当前项目</option>
      </select>
      <button class="btn primary" id="toggle-add">+ 新增</button>
    </div>
    ${
      state.showAdd
        ? `
      <form id="add-form" class="add-form">
        <div class="form-row">
          <select name="kind" class="select">
            <option value="preference">preference</option>
            <option value="project">project</option>
            <option value="feedback">feedback</option>
            <option value="person">person</option>
          </select>
          <select name="scope" class="select">
            <option value="global">global</option>
            <option value="project">project</option>
          </select>
        </div>
        <textarea name="content" class="textarea" rows="3" placeholder="输入记忆内容..." required></textarea>
        <div class="form-actions">
          <button type="button" class="btn" id="cancel-add">取消</button>
          <button type="submit" class="btn primary">保存</button>
        </div>
      </form>`
        : ''
    }
    ${
      error
        ? `<div class="empty error-box">${esc(error)}</div>`
        : items.length === 0
          ? `<div class="empty">没有匹配的 Magpie 记忆</div>`
          : `<div class="list">${items
              .map(
                (item) => `<div class="card">
                  <div class="card-head">
                    <div class="badges"><span class="badge">${esc(item.kind)}</span><span class="badge">${esc(item.scope)}</span></div>
                    <button class="icon-btn danger" data-delete-id="${esc(item.id)}">删除</button>
                  </div>
                  <div class="card-body">${esc(item.content)}</div>
                </div>`
              )
              .join('')}</div>`
    }
    ${footer ? `<div class="footer-info">${esc(footer)}</div>` : ''}
  `;
}

function renderHindsight(): string {
  const { online, url, banks, activeBankId, pages, error } = state.hindsight;
  if (!online) {
    return `<div class="empty"><strong>Hindsight Daemon 未运行</strong><p class="muted">地址：${esc(url || '')}</p><p class="muted">${esc(error || '')}</p></div>`;
  }
  return `
    <div class="controls">
      <select id="bank-select" class="select" style="flex:1;">
        ${banks.map((b) => `<option value="${esc(b.id)}" ${b.id === activeBankId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
      </select>
    </div>
    ${
      state.selectedPage
        ? `<div class="page-viewer"><div class="page-head"><strong>${esc(state.selectedPage.title)}</strong><button class="btn" id="close-page">返回</button></div><pre class="page-content">${esc(state.selectedPage.content)}</pre></div>`
        : pages.length === 0
          ? `<div class="empty">该 Bank 暂无 Mental Model 页面</div>`
          : `<div class="list">${pages.map((p) => `<div class="card clickable" data-page-id="${esc(p.id)}"><div class="card-title">${esc(p.title)}</div></div>`).join('')}</div>`
    }
  `;
}

function render() {
  const root = document.getElementById('root');
  if (!root) return;

  root.innerHTML = `
    <div class="shell">
      <header class="host-strip">
        <div class="source-tabs">
          <button class="src-tab ${state.tab === 'mneme' ? 'active' : ''}" data-tab="mneme">Mneme</button>
          <button class="src-tab ${state.tab === 'magpie' ? 'active' : ''}" data-tab="magpie">Magpie</button>
          <button class="src-tab ${state.tab === 'hindsight' ? 'active' : ''}" data-tab="hindsight">Hindsight</button>
        </div>
        <div class="header-right">
          <button class="foot-btn auto-pill ${state.autoRefresh ? 'on' : ''}" id="auto-refresh-btn" title="每 5 秒静默同步新记忆">
            <span class="live-dot ${state.autoRefresh ? 'on' : ''}"></span>自动
          </button>
          <button class="foot-btn" id="refresh-btn">${dshIcon('refresh', 12)} ${state.loading ? '…' : '刷新'}</button>
        </div>
      </header>
      ${state.notice ? `<div class="notice">${esc(state.notice)}</div>` : ''}
      <main class="main">
        ${state.tab === 'mneme' ? renderMneme() : state.tab === 'magpie' ? renderMagpie() : renderHindsight()}
      </main>
    </div>
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.onclick = () => {
      state.tab = btn.dataset.tab as SourceTab;
      render();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mneme-view]').forEach((btn) => {
    btn.onclick = () => switchMnemeView(btn.dataset.mnemeView as MnemeSubView);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-view-mode]').forEach((btn) => {
    btn.onclick = () => {
      state.viewMode = btn.dataset.viewMode as 'cards' | 'timeline';
      render();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mneme-status]').forEach((btn) => {
    btn.onclick = () => {
      state.mnemeStatusFilter = btn.dataset.mnemeStatus as 'active' | 'pinned' | 'archived' | 'deposited';
      refreshMneme(false);
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mneme-type]').forEach((btn) => {
    btn.onclick = () => {
      state.mnemeType = btn.dataset.mnemeType || 'all';
      refreshMneme(false);
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-min-imp]').forEach((btn) => {
    btn.onclick = () => {
      state.mnemeMinImportance = Number(btn.dataset.minImp || 0);
      render();
    };
  });

  const refreshBtn = document.getElementById('refresh-btn');
  if (refreshBtn) {
    refreshBtn.onclick = () => {
      if (state.tab === 'mneme') {
        if (state.mnemeView === 'memory') refreshMneme(false);
        else if (state.mnemeView === 'affective') loadAffective();
        else if (state.mnemeView === 'diary') loadDiaries();
        else if (state.mnemeView === 'entity') loadEntities();
        else if (state.mnemeView === 'status') loadStatus();
        else if (state.mnemeView === 'persona') loadPersona();
        else loadSettings();
      } else if (state.tab === 'magpie') refreshMagpie();
      else refreshHindsight();
    };
  }

  const affPersonInp = document.getElementById('aff-filter-person') as HTMLInputElement | null;
  const affEmotionInp = document.getElementById('aff-filter-emotion') as HTMLInputElement | null;
  const applyAffFilter = () => {
    state.affectivePerson = (affPersonInp?.value || '').trim();
    state.affectiveEmotion = (affEmotionInp?.value || '').trim();
    state.affectivePersonDraft = state.affectivePerson;
    state.affectiveEmotionDraft = state.affectiveEmotion;
    void loadAffective();
  };
  if (affPersonInp) {
    affPersonInp.oninput = () => { state.affectivePersonDraft = affPersonInp.value; };
    affPersonInp.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) applyAffFilter();
      if (e.key === 'Escape') {
        state.affectivePersonDraft = '';
        state.affectiveEmotionDraft = '';
        render();
      }
    };
  }
  if (affEmotionInp) {
    affEmotionInp.oninput = () => { state.affectiveEmotionDraft = affEmotionInp.value; };
    affEmotionInp.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) applyAffFilter();
      if (e.key === 'Escape') {
        state.affectivePersonDraft = '';
        state.affectiveEmotionDraft = '';
        render();
      }
    };
  }
  document.getElementById('aff-filter-clear')?.addEventListener('click', () => {
    state.affectivePerson = '';
    state.affectiveEmotion = '';
    state.affectivePersonDraft = '';
    state.affectiveEmotionDraft = '';
    void loadAffective();
  });
  document.getElementById('aff-retry-btn')?.addEventListener('click', () => void loadAffective());
  document.getElementById('aff-arch-toggle')?.addEventListener('click', () => {
    state.affectiveArchOpen = !state.affectiveArchOpen;
    if (state.affectiveArchOpen && state.affectiveArchived === null) {
      render();
      void loadArchivedAffective();
    } else {
      render();
    }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-aff-rename-start]').forEach((btn) => {
    btn.onclick = () => {
      state.affectiveRenamingKey = btn.dataset.affRenameStart || null;
      state.affectiveRenamingValue = btn.dataset.affEmotion || '';
      render();
      document.getElementById('affective-rename-input')?.focus();
    };
  });
  const renameInp = document.getElementById('affective-rename-input') as HTMLInputElement | null;
  if (renameInp) {
    renameInp.oninput = () => { state.affectiveRenamingValue = renameInp.value; };
    renameInp.onkeydown = (e) => {
      if (e.key === 'Escape') {
        state.affectiveRenamingKey = null;
        render();
      } else if (e.key === 'Enter' && !e.isComposing) {
        const confirmBtn = document.querySelector<HTMLButtonElement>('[data-aff-rename-confirm]');
        confirmBtn?.click();
      }
    };
  }
  document.querySelectorAll<HTMLButtonElement>('[data-aff-rename-confirm]').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.affRenameConfirm || '';
      const edgeIds = JSON.parse(btn.dataset.affEdges || '[]') as string[];
      const val = state.affectiveRenamingValue.trim();
      if (val) void applyAffectiveAction('rename', edgeIds, key, val);
    };
  });
  document.getElementById('affective-rename-cancel')?.addEventListener('click', () => {
    state.affectiveRenamingKey = null;
    render();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-aff-op]').forEach((btn) => {
    btn.onclick = () => {
      const op = btn.dataset.affOp as 'archive' | 'restore' | 'promote' | 'demote';
      const key = btn.dataset.affKey || op;
      const edgeIds = JSON.parse(btn.dataset.affEdges || '[]') as string[];
      void applyAffectiveAction(op, edgeIds, key);
    };
  });

  document.getElementById('auto-refresh-btn')?.addEventListener('click', () => {
    state.autoRefresh = !state.autoRefresh;
    render();
    if (state.autoRefresh) silentRefreshMneme();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-diary-paper]').forEach((btn) => {
    btn.onclick = () => {
      const mode = btn.dataset.diaryPaper as 'plain' | 'ruled' | 'grid';
      if (mode) {
        state.diaryPaper = mode;
        render();
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-diary-bucket]').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.diaryBucket;
      if (!key) return;
      const bucket = state.diaryBuckets.find((b) => b.key === key);
      state.selectedDiaryBucket = key;
      const firstDate = bucket?.entries[0]?.date;
      if (firstDate) selectDiaryEntry(key, firstDate);
      else render();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-diary-date]').forEach((btn) => {
    btn.onclick = () => {
      const date = btn.dataset.diaryDate;
      if (date && state.selectedDiaryBucket) selectDiaryEntry(state.selectedDiaryBucket, date);
    };
  });

  document.getElementById('run-diary-btn')?.addEventListener('click', () => {
    void runDiaryNow();
  });

  document.getElementById('copy-diary-btn')?.addEventListener('click', async () => {
    const text = state.diaryEntry?.raw || state.diaryEntry?.body || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNotice('已复制日记全文');
    } catch {
      setNotice('复制失败，请手动选择复制');
    }
  });

  const mSearchInput = document.getElementById('mneme-search-input') as HTMLInputElement | null;
  if (mSearchInput) {
    mSearchInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        state.mnemeQuery = mSearchInput.value;
        refreshMneme(false);
      }
    };
  }
  const mSearchBtn = document.getElementById('mneme-search-btn');
  if (mSearchBtn && mSearchInput) {
    mSearchBtn.onclick = () => {
      state.mnemeQuery = mSearchInput.value;
      refreshMneme(false);
    };
  }
  const mSort = document.getElementById('mneme-sort') as HTMLSelectElement | null;
  if (mSort) {
    mSort.onchange = () => {
      state.mnemeSort = mSort.value as State['mnemeSort'];
      refreshMneme(false);
    };
  }

  document.getElementById('toggle-add-mneme')?.addEventListener('click', () => {
    state.showAddMneme = !state.showAddMneme;
    state.editingItem = null;
    render();
  });
  document.getElementById('cancel-add-mneme')?.addEventListener('click', () => {
    state.showAddMneme = false;
    render();
  });

  const addMnemeForm = document.getElementById('add-mneme-form') as HTMLFormElement | null;
  if (addMnemeForm) {
    addMnemeForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(addMnemeForm);
      const tags = String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean);
      const res = await app.callServerTool({
        name: 'app_save_mneme',
        arguments: {
          type: String(fd.get('type') || 'preference'),
          importance: Number(fd.get('importance') || 4),
          workspaceScope: String(fd.get('workspaceScope') || '').trim() || undefined,
          title: String(fd.get('title') || '').trim() || undefined,
          content: String(fd.get('content') || '').trim(),
          tags,
        },
      });
      const ok = (res.structuredContent as { ok?: boolean })?.ok !== false;
      state.showAddMneme = false;
      setNotice(ok ? '已保存到 Mneme' : '保存失败');
      await refreshMneme(false);
    };
  }

  document.querySelectorAll<HTMLButtonElement>('[data-edit-mneme]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.editMneme;
      state.editingItem = state.mneme.items.find((x) => x.id === id) || null;
      state.showAddMneme = false;
      render();
    };
  });
  document.getElementById('cancel-edit-mneme')?.addEventListener('click', () => {
    state.editingItem = null;
    render();
  });

  const editForm = document.getElementById('edit-mneme-form') as HTMLFormElement | null;
  if (editForm && state.editingItem) {
    const targetId = state.editingItem.id;
    editForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(editForm);
      const tags = String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean);
      const res = await app.callServerTool({
        name: 'app_update_mneme',
        arguments: {
          id: targetId,
          type: String(fd.get('type')),
          importance: Number(fd.get('importance')),
          title: String(fd.get('title') || '').trim(),
          content: String(fd.get('content') || '').trim(),
          tags,
        },
      });
      const ok = (res.structuredContent as { ok?: boolean })?.ok !== false;
      state.editingItem = null;
      setNotice(ok ? '已更新记忆' : '更新失败');
      await refreshMneme(false);
    };
  }

  document.querySelectorAll<HTMLButtonElement>('[data-pin-mneme]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.pinMneme!;
      await app.callServerTool({ name: 'app_pin_mneme', arguments: { id } });
      await refreshMneme(false);
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-del-mneme]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.delMneme!;
      await app.callServerTool({ name: 'app_delete_mneme', arguments: { id } });
      setNotice('已删除记忆');
      await refreshMneme(false);
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-toggle-expand]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.toggleExpand!;
      if (state.expandedIds.has(id)) state.expandedIds.delete(id);
      else state.expandedIds.add(id);
      render();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tag-search]').forEach((btn) => {
    btn.onclick = () => {
      state.mnemeQuery = btn.dataset.tagSearch || '';
      refreshMneme(false);
    };
  });

  document.getElementById('mneme-load-more')?.addEventListener('click', () => refreshMneme(true));

  document.getElementById('export-json')?.addEventListener('click', async () => {
    const res = await app.callServerTool({
      name: 'app_export_mneme',
      arguments: { format: 'json', type: state.mnemeType, query: state.mnemeQuery },
    });
    const d = res.structuredContent as { ok?: boolean; content?: string; count?: number };
    if (d?.ok && d.content) {
      triggerDownload('mneme-export.json', d.content, 'application/json');
      setNotice(`已导出 ${d.count} 条 JSON`);
    }
  });

  document.getElementById('export-md')?.addEventListener('click', async () => {
    const res = await app.callServerTool({
      name: 'app_export_mneme',
      arguments: { format: 'markdown', type: state.mnemeType, query: state.mnemeQuery },
    });
    const d = res.structuredContent as { ok?: boolean; content?: string; count?: number };
    if (d?.ok && d.content) {
      triggerDownload('mneme-export.md', d.content, 'text/markdown');
      setNotice(`已导出 ${d.count} 条 Markdown`);
    }
  });

  const eInput = document.getElementById('entity-search-input') as HTMLInputElement | null;
  if (eInput) {
    eInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        state.entityQuery = eInput.value;
        loadEntities();
      }
    };
  }
  document.getElementById('entity-search-btn')?.addEventListener('click', () => {
    if (eInput) state.entityQuery = eInput.value;
    loadEntities();
  });

  const statusDetails = document.getElementById('status-legacy-details') as HTMLDetailsElement | null;
  if (statusDetails) {
    statusDetails.ontoggle = () => {
      state.statusLegacyOpen = statusDetails.open;
    };
  }

  const donutSvg = document.getElementById('status-donut-svg');
  const legendEl = document.getElementById('status-donut-legend');
  if (donutSvg && legendEl) {
    const setDonutFocus = (op: string | null) => {
      donutSvg.classList.toggle('has-focus', Boolean(op));
      donutSvg.querySelectorAll<SVGElement>('[data-donut-op]').forEach((seg) => {
        seg.classList.toggle('focused', Boolean(op && seg.dataset.donutOp === op));
      });
      legendEl.querySelectorAll<HTMLElement>('[data-legend-op]').forEach((row) => {
        const rowOp = row.dataset.legendOp || '';
        row.classList.toggle('focused', Boolean(op && rowOp === op));
        row.classList.toggle('dim', Boolean(op && rowOp !== op));
      });
    };
    legendEl.querySelectorAll<HTMLElement>('[data-legend-op]').forEach((row) => {
      row.onmouseenter = () => setDonutFocus(row.dataset.legendOp || null);
      row.onmouseleave = () => setDonutFocus(null);
    });
  }

  const maintDaysInput = document.getElementById('maint-days-input') as HTMLInputElement | null;
  if (maintDaysInput) {
    maintDaysInput.oninput = () => {
      state.statusMaintDays = maintDaysInput.value;
      const curReport = state.statusMaintReport || state.statusData?.maintenance;
      const staleNow = !curReport || String(curReport.olderThanDays) !== state.statusMaintDays.trim();
      const armBtn = document.getElementById('maint-arm-btn') as HTMLButtonElement | null;
      if (armBtn) armBtn.disabled = staleNow || state.statusMaintRunning || state.statusMaintEstimating;
    };
  }
  document.getElementById('maint-vacuum-check')?.addEventListener('change', (e) => {
    state.statusMaintVacuum = (e.target as HTMLInputElement).checked;
  });
  document.getElementById('maint-estimate-btn')?.addEventListener('click', async () => {
    const raw = state.statusMaintDays.trim();
    if (!/^\d+$/.test(raw) || Number(raw) > 3650) {
      state.statusMaintError = '保留窗口要填 0~3650 之间的整数';
      state.statusMaintArmed = false;
      render();
      return;
    }
    state.statusMaintEstimating = true;
    state.statusMaintError = '';
    state.statusMaintArmed = false;
    state.statusMaintResult = null;
    render();
    try {
      const res = await app.callServerTool({
        name: 'app_mneme_reclaim_estimate',
        arguments: { olderThanDays: Number(raw) },
      });
      const d = res.structuredContent as { ok?: boolean; error?: string } & NonNullable<MnemeStatus['maintenance']>;
      if (d?.ok) state.statusMaintReport = d;
      else state.statusMaintError = d?.error || '回收估算失败';
    } catch (err) {
      state.statusMaintError = err instanceof Error ? err.message : String(err);
    } finally {
      state.statusMaintEstimating = false;
      render();
    }
  });
  document.getElementById('maint-arm-btn')?.addEventListener('click', () => {
    state.statusMaintArmed = true;
    render();
  });
  document.getElementById('maint-cancel-btn')?.addEventListener('click', () => {
    state.statusMaintArmed = false;
    render();
  });
  document.getElementById('maint-confirm-btn')?.addEventListener('click', async () => {
    state.statusMaintRunning = true;
    state.statusMaintError = '';
    render();
    try {
      const res = await app.callServerTool({
        name: 'app_mneme_reclaim_execute',
        arguments: {
          olderThanDays: Number(state.statusMaintDays || 7),
          vacuum: state.statusMaintVacuum,
          confirm: true,
        },
      });
      const d = res.structuredContent as { ok?: boolean; error?: string } & NonNullable<State['statusMaintResult']>;
      if (d?.ok) {
        state.statusMaintResult = d;
        state.statusMaintArmed = false;
        setNotice('存储回收已完成');
        await loadStatus();
      } else {
        state.statusMaintError = d?.error || '回收失败';
      }
    } catch (err) {
      state.statusMaintError = err instanceof Error ? err.message : String(err);
    } finally {
      state.statusMaintRunning = false;
      render();
    }
  });

  document.getElementById('status-refresh-conflicts')?.addEventListener('click', () => {
    void loadStatus();
  });
  document.getElementById('dream-run-now-btn')?.addEventListener('click', async () => {
    if (state.statusDreamRunning) return;
    state.statusDreamRunning = true;
    state.statusDreamError = '';
    render();
    try {
      const res = await app.callServerTool({
        name: 'app_mneme_dream_run',
        arguments: { force: true },
      });
      const d = res.structuredContent as NonNullable<NonNullable<MnemeStatus['dreamTakeover']>['lastTakeover']> & {
        ok?: boolean;
        skipped?: boolean;
        message?: string;
        error?: string;
      };
      if (d) {
        state.statusDreamResult = d;
        if (d.ok) {
          setNotice(d.message || '做梦巩固已完成');
          await loadStatus();
        } else {
          state.statusDreamError = d.message || d.error || '未能执行做梦巩固';
        }
      }
    } catch (err) {
      state.statusDreamError = err instanceof Error ? err.message : String(err);
    } finally {
      state.statusDreamRunning = false;
      render();
    }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-conflict-toggle]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.conflictToggle!;
      if (state.statusConflictOpenIds.has(id)) state.statusConflictOpenIds.delete(id);
      else state.statusConflictOpenIds.add(id);
      render();
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-conflict-copy]').forEach((btn) => {
    btn.onclick = async () => {
      const key = btn.dataset.conflictCopy!;
      const txt = btn.dataset.conflictText || '';
      try {
        await navigator.clipboard?.writeText(txt);
        state.statusConflictCopiedKey = key;
        render();
        setTimeout(() => {
          if (state.statusConflictCopiedKey === key) {
            state.statusConflictCopiedKey = null;
            render();
          }
        }, 1500);
      } catch {}
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-conflict-resolve]').forEach((btn) => {
    btn.onclick = async () => {
      if (state.statusConflictBusy) return;
      const [id, winnerRaw, applyRaw] = (btn.dataset.conflictResolve || '').split('|');
      if (!id) return;
      state.statusConflictBusy = true;
      render();
      try {
        const res = await app.callServerTool({
          name: 'app_mneme_resolve_conflict',
          arguments: {
            id,
            winner: winnerRaw === 'a' || winnerRaw === 'b' ? winnerRaw : null,
            apply: applyRaw === '1',
          },
        });
        const ok = (res.structuredContent as { ok?: boolean })?.ok;
        if (ok) {
          setNotice('冲突已处理');
          await loadStatus();
        } else {
          setNotice('处理冲突失败');
        }
      } finally {
        state.statusConflictBusy = false;
        render();
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>('[data-wb-browse]').forEach((btn) => {
    btn.onclick = () => {
      const target = btn.dataset.wbBrowse as 'deposited' | 'archived';
      state.mnemeView = 'memory';
      state.mnemeStatusFilter = target;
      void refreshMneme(false);
    };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-wb-restore]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.wbRestore!;
      if (!id || state.statusRestoringId) return;
      state.statusRestoringId = id;
      render();
      try {
        const res = await app.callServerTool({ name: 'app_mneme_restore_memory', arguments: { id } });
        if ((res.structuredContent as { ok?: boolean })?.ok) {
          setNotice('已恢复记忆');
          await loadStatus();
        }
      } finally {
        state.statusRestoringId = '';
        render();
      }
    };
  });

  document.querySelectorAll<HTMLElement>('[data-select-entity], [data-entity-id]').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.selectEntity || el.dataset.entityId;
      if (id) selectEntity(id);
    };
  });

  const personaForm = document.getElementById('persona-form') as HTMLFormElement | null;
  if (personaForm) {
    personaForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(personaForm);
      const persona: PersonaData = {
        name: String(fd.get('name') || ''),
        personality: String(fd.get('personality') || ''),
        replyStyle: String(fd.get('replyStyle') || ''),
        scenario: String(fd.get('scenario') || ''),
        mesExample: state.personaData?.mesExample || '',
        enabled: (personaForm.querySelector('[name="enabled"]') as HTMLInputElement)?.checked ?? true,
      };
      const res = await app.callServerTool({ name: 'app_save_mneme_persona', arguments: { persona } });
      if ((res.structuredContent as { ok?: boolean })?.ok) {
        state.personaData = persona;
        setNotice('人格卡已保存');
      }
    };
  }

  document.querySelectorAll<HTMLButtonElement>('[data-del-rule]').forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.dataset.delRule);
      const next = (state.settingsData?.rules || []).filter((_, i) => i !== idx);
      await app.callServerTool({ name: 'app_save_mneme_rules', arguments: { rules: next } });
      await loadSettings();
      setNotice('已更新规则');
    };
  });

  const addRuleForm = document.getElementById('add-rule-form') as HTMLFormElement | null;
  if (addRuleForm) {
    addRuleForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(addRuleForm);
      const r = String(fd.get('rule') || '').trim();
      if (!r) return;
      const next = [...(state.settingsData?.rules || []), r];
      await app.callServerTool({ name: 'app_save_mneme_rules', arguments: { rules: next } });
      await loadSettings();
      setNotice('已添加规则');
    };
  }

  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        state.query = searchInput.value;
        refreshMagpie();
      }
    };
  }
  const scopeSelect = document.getElementById('scope-select') as HTMLSelectElement | null;
  if (scopeSelect) {
    scopeSelect.onchange = () => {
      state.scope = scopeSelect.value;
      refreshMagpie();
    };
  }
  document.getElementById('toggle-add')?.addEventListener('click', () => {
    state.showAdd = !state.showAdd;
    render();
  });
  document.getElementById('cancel-add')?.addEventListener('click', () => {
    state.showAdd = false;
    render();
  });
  const addForm = document.getElementById('add-form') as HTMLFormElement | null;
  if (addForm) {
    addForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(addForm);
      await app.callServerTool({
        name: 'app_save_magpie',
        arguments: {
          kind: String(fd.get('kind') || 'preference'),
          scope: String(fd.get('scope') || 'global'),
          content: String(fd.get('content') || '').trim(),
        },
      });
      state.showAdd = false;
      await refreshMagpie();
    };
  }
  document.querySelectorAll<HTMLButtonElement>('[data-delete-id]').forEach((btn) => {
    btn.onclick = async () => {
      await app.callServerTool({ name: 'app_forget_magpie', arguments: { id: btn.dataset.deleteId } });
      await refreshMagpie();
    };
  });

  const bankSelect = document.getElementById('bank-select') as HTMLSelectElement | null;
  if (bankSelect) {
    bankSelect.onchange = () => {
      state.selectedPage = null;
      refreshHindsight(bankSelect.value);
    };
  }
  document.querySelectorAll<HTMLElement>('[data-page-id]').forEach((el) => {
    el.onclick = async () => {
      if (!state.hindsight.activeBankId) return;
      const res = await app.callServerTool({
        name: 'app_read_hindsight_page',
        arguments: { bankId: state.hindsight.activeBankId, pageId: el.dataset.pageId },
      });
      const d = res.structuredContent as { ok?: boolean; id?: string; title?: string; content?: string };
      if (d?.ok) {
        state.selectedPage = { id: d.id || '', title: d.title || '', content: d.content || '' };
        render();
      }
    };
  });
  document.getElementById('close-page')?.addEventListener('click', () => {
    state.selectedPage = null;
    render();
  });
}

function injectStyles() {
  const style = document.createElement('style');
  style.textContent = `
    :root {
      --bg: var(--color-background-primary, #ffffff);
      --bg-soft: color-mix(in srgb, var(--fg) 3%, transparent);
      --bg-elevated: color-mix(in srgb, var(--fg) 6%, transparent);
      --border: var(--color-border-primary, rgba(0,0,0,0.1));
      --border-soft: color-mix(in srgb, var(--border) 65%, transparent);
      --fg: var(--color-text-primary, #1f2328);
      --muted: color-mix(in srgb, var(--fg) 58%, transparent);
      --accent: var(--color-accent-primary, #2563eb);
      --danger: #dc2626;
      --warn: color-mix(in srgb, #dd8629 65%, var(--fg));
      --success: #16a34a;
      --pin: #d97706;
      --rule: color-mix(in srgb, var(--fg) 18%, transparent);
      --affect-1: color-mix(in srgb, color-mix(in srgb, #22c55e 62%, #7f8287) 64%, var(--fg));
      --affect-2: color-mix(in srgb, color-mix(in srgb, #f59e0b 62%, #7f8287) 68%, var(--fg));
      --affect-3: color-mix(in srgb, color-mix(in srgb, #a78bfa 74%, #7f8287) 62%, var(--fg));
      --affect-4: color-mix(in srgb, color-mix(in srgb, #3b82f6 62%, #7f8287) 70%, var(--fg));
      --affect-5: color-mix(in srgb, color-mix(in srgb, #ef4444 62%, #7f8287) 67%, var(--fg));
      --chart-1: color-mix(in srgb, color-mix(in srgb, #3b82f6 62%, #7f8287) 70%, var(--fg));
      --chart-2: color-mix(in srgb, color-mix(in srgb, #22c55e 62%, #7f8287) 64%, var(--fg));
      --chart-3: color-mix(in srgb, color-mix(in srgb, #f59e0b 62%, #7f8287) 74%, var(--fg));
      --chart-4: color-mix(in srgb, color-mix(in srgb, #ef4444 62%, #7f8287) 67%, var(--fg));
      --chart-5: color-mix(in srgb, color-mix(in srgb, #a78bfa 74%, #7f8287) 62%, var(--fg));
      --chart-6: color-mix(in srgb, var(--fg) 50%, transparent);
      --sink-added: color-mix(in srgb, color-mix(in srgb, #f59e0b 62%, #7f8287) 74%, var(--fg));
      --sink-merged: color-mix(in srgb, color-mix(in srgb, #22c55e 62%, #7f8287) 64%, var(--fg));
      --heat-1: color-mix(in srgb, var(--accent) 85%, var(--fg));
      --heat-2: color-mix(in srgb, var(--accent) 70%, var(--fg));
      --heat-3: color-mix(in srgb, var(--accent) 55%, var(--fg));
      --heat-4: color-mix(in srgb, var(--accent) 40%, var(--fg));
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      height: 100%;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      color: var(--fg);
      background: var(--bg);
      -webkit-font-smoothing: antialiased;
    }
    #root { height: 100%; }
    .shell { display: flex; flex-direction: column; height: 100vh; min-height: 0; overflow: hidden; background: var(--bg); }
    .host-strip {
      flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 4px 12px; border-bottom: 1px solid var(--border-soft);
    }
    .header-right { display: flex; align-items: center; gap: 4px; }
    .source-tabs { display: inline-flex; gap: 2px; }
    .src-tab {
      border: none; background: transparent; color: var(--muted); padding: 3px 8px;
      font-size: 11.5px; font-weight: 500; border-radius: 6px; cursor: pointer;
    }
    .src-tab:hover { color: var(--fg); background: var(--bg-soft); }
    .src-tab.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); font-weight: 600; }
    .foot-btn {
      display: inline-flex; align-items: center; gap: 4px; border: none; background: transparent;
      color: var(--muted); cursor: pointer; font-family: inherit; font-size: 12px; padding: 3px 8px; border-radius: 6px;
    }
    .foot-btn:hover { background: var(--bg-elevated); color: var(--fg); }
    .auto-pill.on { color: var(--fg); }
    .live-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); opacity: 0.45; }
    .live-dot.on { background: var(--success); opacity: 1; }
    .main { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }

    .dsh-topbar {
      flex: none; position: relative; display: flex; align-items: center; justify-content: center; gap: 6px;
      border-bottom: 1px solid var(--border); padding: 0 16px; min-height: 48px; overflow-x: auto;
    }
    .dsh-tabs { display: flex; align-items: stretch; height: 48px; gap: 2px; }
    .dsh-tab {
      position: relative; border: none; background: transparent; color: var(--muted); padding: 0 14px;
      font-family: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer;
      display: inline-flex; align-items: center; gap: 7px; transition: color 0.12s ease; white-space: nowrap;
    }
    .dsh-tab:hover { color: var(--fg); }
    .dsh-tab.active { color: var(--accent); }
    .dsh-tab.active::after { content: ""; position: absolute; left: 10px; right: 10px; bottom: 0; height: 2.5px; border-radius: 2px; background: var(--accent); }
    .dsh-xtools { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); display: flex; align-items: center; gap: 6px; }
    @media (max-width: 720px) { .dsh-topbar { justify-content: flex-start; } .dsh-xtools { position: static; transform: none; margin-left: auto; } }

    .seg { display: inline-flex; align-items: center; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .seg button { border: none; background: transparent; color: var(--muted); cursor: pointer; font-family: inherit; font-size: 12px; padding: 4px 10px; }
    .seg button:hover { color: var(--fg); }
    .seg button.active { background: var(--bg-elevated); color: var(--fg); font-weight: 500; }

    /* Memory explorer: flat hairline two-column */
    .mem-layout { flex: 1; min-height: 0; display: flex; flex-direction: row; overflow: hidden; }
    .mem-sidebar {
      flex: none; width: 224px; min-height: 0; overflow-y: auto; padding: 14px 12px;
      border-right: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px;
    }
    @media (max-width: 640px) {
      .mem-layout { flex-direction: column; }
      .mem-sidebar { width: 100%; max-height: 40vh; border-right: none; border-bottom: 1px solid var(--border); }
    }
    .side-colhead { font-size: 12px; font-weight: 500; color: var(--muted); padding: 2px 4px 4px; }
    .side-section { display: flex; flex-direction: column; gap: 6px; }
    .side-section-sep { margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--border-soft); }
    .side-pills { display: flex; flex-wrap: wrap; gap: 4px; }
    .side-pill {
      height: 26px; padding: 0 9px; border-radius: 8px; border: 1px solid transparent; background: transparent;
      color: var(--muted); cursor: pointer; font-family: inherit; font-size: 12px; display: inline-flex; align-items: center;
    }
    .side-pill:hover { background: var(--bg-elevated); color: var(--fg); }
    .side-pill.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); font-weight: 500; }
    .side-actions { display: flex; gap: 6px; }

    .search-wrap { position: relative; display: flex; align-items: center; }
    .search-ico { position: absolute; left: 9px; color: var(--muted); pointer-events: none; display: inline-flex; }
    .search-inp { padding-left: 28px !important; width: 100%; height: 30px; }

    .mem-main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .dot-bar { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; padding: 8px 16px; border-bottom: 1px solid var(--border); }
    .dot-chips { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; flex: 1; }
    .dot-bar-right { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
    .xcount { font-size: 12px; color: var(--muted); }
    .dot-chip {
      display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 8px;
      background: transparent; color: var(--muted); padding: 4px 9px; font-family: inherit; font-size: 12.5px; cursor: pointer;
    }
    .dot-chip:hover { background: var(--bg-soft); color: var(--fg); }
    .dot-chip.active { background: var(--bg-elevated); color: var(--fg); font-weight: 500; }
    .chip-num { font-size: 11.5px; opacity: 0.72; font-variant-numeric: tabular-nums; }
    .type-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    .ring-dot { width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid currentColor; opacity: 0.55; display: inline-block; }

    .mem-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 20px; }
    .cards-grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(252px, 100%), 1fr)); gap: 14px; padding: 18px 20px 28px; align-content: start; }
    .dsh-card {
      background: var(--bg); border: 1px solid var(--border); border-radius: 12px;
      padding: 12px 13px; display: flex; flex-direction: column; gap: 7px;
      transition: border-color 0.12s ease, box-shadow 0.12s ease, transform 0.12s ease;
    }
    .dsh-card:hover { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); box-shadow: 0 6px 20px color-mix(in srgb, var(--fg) 8%, transparent); transform: translateY(-1px); }
    .dsh-card.card-pinned { border-color: color-mix(in srgb, var(--pin) 55%, var(--border)); }
    .dsh-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11.5px; color: var(--muted); }
    .dsh-type { display: inline-flex; align-items: center; gap: 6px; font-weight: 500; }
    .dsh-time { font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .dsh-card-title { font-weight: 600; font-size: 13.5px; line-height: 19px; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .dsh-card-body { font-size: 12.5px; line-height: 18px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
    .dsh-card-body.expanded { display: block; white-space: pre-wrap; }
    .dsh-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: auto; font-size: 11.5px; color: var(--muted); }
    .dsh-foot-left { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; }
    .scope-chip { font-size: 11px; padding: 0 7px; height: 18px; line-height: 18px; border-radius: 6px; color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent); max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dsh-card .card-actions { opacity: 0; transition: opacity 0.12s ease; }
    .dsh-card:hover .card-actions { opacity: 1; }

    /* Shared controls */
    .controls { display: flex; gap: 6px; align-items: center; }
    .input, .select, .textarea {
      background: var(--bg); color: var(--fg); border: 1px solid var(--border);
      border-radius: 8px; padding: 5px 10px; font-size: 13px; font-family: inherit;
      transition: border-color 0.12s ease, box-shadow 0.12s ease;
    }
    .input:focus, .select:focus, .textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 14%, transparent); }
    .input { flex: 1; min-width: 0; }
    .textarea { width: 100%; resize: vertical; line-height: 1.6; }
    .btn {
      background: transparent; color: var(--fg); border: 1px solid var(--border);
      border-radius: 8px; height: 30px; padding: 0 12px; font-size: 12px; font-weight: 500;
      cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    }
    .btn:hover { background: var(--bg-soft); }
    .btn.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
    .btn.primary:hover { opacity: 0.92; }

    .stars { font-size: 11px; color: #f59e0b; letter-spacing: 0.5px; }
    .stars-dim { opacity: 0.28; }
    .card-actions { display: flex; gap: 4px; }
    .icon-btn { border: none; background: transparent; color: var(--muted); cursor: pointer; font-size: 11px; padding: 2px 6px; border-radius: 5px; }
    .icon-btn:hover { color: var(--fg); background: var(--bg-elevated); }
    .icon-btn.danger:hover { color: var(--danger); background: color-mix(in srgb, var(--danger) 10%, transparent); }
    .link-btn { border: none; background: transparent; color: var(--accent); cursor: pointer; font-size: 11.5px; padding: 0; align-self: flex-start; font-weight: 500; }
    .tags { display: flex; gap: 5px; flex-wrap: wrap; }
    .tag { font-size: 11px; color: var(--muted); background: var(--bg-soft); border: none; padding: 1px 7px; border-radius: 6px; cursor: pointer; }
    .tag:hover { color: var(--accent); }
    .timeline-group { display: flex; flex-direction: column; gap: 6px; }
    .timeline-day { font-weight: 600; font-size: 13px; padding: 6px 0 4px; border-bottom: 1px solid var(--border-soft); }
    .add-form { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .form-title { font-weight: 600; font-size: 13.5px; }
    .form-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .check-row { display: flex; align-items: center; gap: 6px; font-size: 12.5px; }
    .load-more { display: flex; justify-content: center; padding: 10px 0 20px; }
    .footer-info { font-size: 11.5px; color: var(--muted); text-align: center; padding: 6px 0 12px; }
    .notice { background: color-mix(in srgb, var(--accent) 12%, transparent); border-bottom: 1px solid color-mix(in srgb, var(--accent) 30%, transparent); padding: 6px 14px; font-size: 12px; color: var(--fg); }
    .empty { text-align: center; padding: 28px 14px; color: var(--muted); font-size: 13px; }
    .error-box { color: var(--danger); }
    .muted { color: var(--muted); font-size: 11.5px; }

    /* Entity explorer: hairline rail + borderless detail */
    .ent-layout { flex: 1; min-height: 0; display: flex; overflow: hidden; }
    .ent-rail { flex: none; width: 224px; min-height: 0; display: flex; flex-direction: column; border-right: 1px solid var(--border); padding-top: 12px; }
    .ent-rail-head { flex: none; padding: 0 12px 10px; border-bottom: 1px solid var(--border-soft); }
    .ent-rail-body { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 10px 16px; display: flex; flex-direction: column; gap: 2px; }
    .ent-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 8px; border: none; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; font-family: inherit; font-size: 13px; text-align: left; }
    .ent-item:hover { background: var(--bg-soft); color: var(--fg); }
    .ent-item.active { background: var(--bg-elevated); color: var(--fg); font-weight: 500; }
    .ent-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ent-mentions { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .ent-detail { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; padding: 20px 24px 32px; }
    .ent-inner { max-width: 720px; }
    .ent-title { display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 600; color: var(--fg); }
    .ent-meta { display: flex; gap: 14px; margin-top: 4px; font-size: 12px; color: var(--muted); }
    .ent-layer { margin-top: 22px; }
    .ent-layerhead { display: flex; align-items: baseline; gap: 8px; font-size: 13px; font-weight: 600; color: var(--fg); margin-bottom: 10px; }
    .ent-layercount { font-size: 12px; font-weight: 400; color: var(--muted); }
    .attr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
    .attr-card { border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; }
    .attr-key { font-size: 11px; color: var(--muted); margin-bottom: 2px; }
    .attr-val { font-size: 13px; color: var(--fg); word-break: break-word; }
    .rel-list { display: flex; flex-direction: column; gap: 2px; }
    .ent-relrow { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px 10px; border: none; border-radius: 8px; background: transparent; color: var(--fg); cursor: pointer; font-family: inherit; font-size: 13px; text-align: left; }
    .ent-relrow:hover { background: var(--bg-soft); }
    .ent-reltype { font-size: 11px; color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); border-radius: 6px; padding: 0 6px; }
    .ent-relname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .graph-box { border: 1px solid var(--border); border-radius: 10px; padding: 6px; background: var(--bg); }
    .ego-svg { width: 100%; height: auto; display: block; color: var(--fg); }

    /* Status: exact DSH TokenFlow + Legacy Drawer + Maintenance + ConflictQueue + Workbench */
    .mneme-status { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 24px 40px; container-type: inline-size; }
    .mneme-statushead { max-width: 1000px; margin: 0 auto 10px; font-size: 12px; font-weight: 600; letter-spacing: 0.02em; color: var(--muted); }
    .mneme-statusgrid + .mneme-statushead, .wblist + .mneme-statushead { margin-top: 24px; }
    .mneme-statusgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; max-width: 1000px; margin: 0 auto 12px; }
    .mneme-statusgrid--overview { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
    @container (min-width: 452px) { .mneme-statuscard--wide { grid-column: span 2; } }
    .mneme-kpiband { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; max-width: 1000px; margin: 0 auto 12px; }
    @container (max-width: 560px) { .mneme-kpiband { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container (max-width: 360px) { .mneme-kpiband .status-num { font-size: 18px; line-height: 26px; overflow-wrap: anywhere; } .mneme-barlabels span { font-size: 9px; white-space: nowrap; } .mneme-sinklabels span:nth-child(even) { visibility: hidden; } }
    .status-card { min-width: 0; border: 1px solid var(--border); border-radius: 12px; padding: 16px 16px 12px; background: var(--bg); }
    .status-num { font-size: 24px; font-weight: 600; line-height: 32px; color: var(--fg); font-variant-numeric: tabular-nums; margin-top: 2px; }
    .mneme-statusnum--warn { color: var(--warn); }
    .status-cap { margin-top: 4px; font-size: 12.5px; line-height: 18px; color: var(--muted); word-break: break-word; }
    .mneme-xcolhead { font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--muted); margin: 0; }
    .stat-rows { margin-top: 10px; display: flex; flex-direction: column; gap: 4px; }
    .stat-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 12px; line-height: 17px; color: var(--muted); }
    .stat-row > span:first-child { flex: none; white-space: nowrap; }
    .stat-rowval { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--fg); font-variant-numeric: tabular-nums; text-align: right; }
    .mneme-statrow--warn, .mneme-statrow--warn .stat-rowval { color: var(--warn); }
    .mneme-statfoot { margin-top: 8px; font-size: 11px; line-height: 16px; color: var(--muted); }
    .mneme-tokenflow { max-width: 1000px; margin: 0 auto 12px; border: 1px solid var(--border); border-radius: 12px; padding: 16px 16px 12px; background: var(--bg); }
    .mneme-donutwrap { display: flex; gap: 20px; align-items: center; margin-top: 12px; }
    @container (max-width: 480px) { .mneme-donutwrap { flex-direction: column; align-items: stretch; } .mneme-donutbox { align-self: center; } }
    .mneme-donutbox { position: relative; flex: none; width: 148px; height: 148px; }
    .mneme-donutbox svg { width: 100%; height: 100%; display: block; }
    .mneme-donut-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
    .mneme-donut-center b { font-size: 19px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--fg); }
    .mneme-donut-center span { font-size: 11px; color: var(--muted); margin-top: 1px; }
    .mneme-donut circle.mneme-seg { fill: none; stroke-width: 5.6; transition: opacity 0.15s; }
    .mneme-donut.has-focus circle.mneme-seg:not(.focused) { opacity: 0.35; }
    .mneme-seg--1 { stroke: var(--chart-1); } .mneme-seg--2 { stroke: var(--chart-2); }
    .mneme-seg--3 { stroke: var(--chart-3); } .mneme-seg--4 { stroke: var(--chart-4); }
    .mneme-seg--5 { stroke: var(--chart-5); } .mneme-seg--6 { stroke: var(--chart-6); }
    .mneme-legend { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .mneme-legendrow { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 8px; cursor: default; font-size: 12.5px; line-height: 18px; color: var(--fg); }
    .mneme-legendrow:hover, .mneme-legendrow.focused { background: var(--bg-soft); }
    .mneme-legendrow.dim { opacity: 0.45; }
    .mneme-legenddot { flex: none; width: 10px; height: 10px; border-radius: 3px; }
    .mneme-dot--1 { background: var(--chart-1); } .mneme-dot--2 { background: var(--chart-2); }
    .mneme-dot--3 { background: var(--chart-3); } .mneme-dot--4 { background: var(--chart-4); }
    .mneme-dot--5 { background: var(--chart-5); } .mneme-dot--6 { background: var(--chart-6); }
    .mneme-legendname { color: var(--fg); white-space: nowrap; }
    .mneme-legendsub { color: var(--muted); font-size: 11px; }
    .mneme-legendval { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
    .mneme-legendpct { flex: none; width: 46px; text-align: right; font-variant-numeric: tabular-nums; color: var(--fg); font-weight: 600; }
    .mneme-bars { position: relative; height: 150px; margin-top: 14px; }
    .mneme-gridline { position: absolute; left: 0; right: 0; border-top: 1px dashed var(--border); }
    .mneme-gridlabel { position: absolute; right: 0; transform: translateY(-58%); font-size: 10px; color: var(--muted); }
    .mneme-barcols { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 8px; padding: 0 2px; }
    .mneme-barcol { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; }
    .mneme-bar { border-radius: 5px 5px 2px 2px; background: var(--accent); min-height: 2px; transition: opacity 0.15s; }
    .mneme-barcol:hover .mneme-bar { opacity: 0.8; }
    .mneme-barlabels { display: flex; gap: 8px; padding: 6px 2px 0; }
    .mneme-barlabels span { flex: 1; min-width: 0; text-align: center; font-size: 10.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .mneme-flowrow { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 20px; align-items: start; }
    @container (max-width: 760px) { .mneme-flowrow { grid-template-columns: minmax(0, 1fr); } }
    .mneme-flowheat { min-width: 0; }
    .mneme-flowsink { min-width: 0; display: flex; flex-direction: column; }
    .mneme-heatmonths { display: grid; grid-auto-flow: column; grid-auto-columns: 11px; gap: 2px; margin-top: 10px; padding-left: 16px; font-size: 9.5px; line-height: 14px; color: var(--muted); }
    .mneme-heatwrap { display: flex; gap: 4px; }
    .mneme-heatrows { display: grid; grid-template-rows: repeat(7, 11px); gap: 2px; margin-top: 4px; width: 12px; font-size: 9.5px; line-height: 11px; color: var(--muted); text-align: right; }
    .mneme-heatgrid { display: grid; grid-auto-flow: column; grid-template-rows: repeat(7, 11px); gap: 2px; margin-top: 4px; }
    .mneme-heatcell { width: 11px; height: 11px; border-radius: 2px; background: var(--bg-elevated); }
    .mneme-heatcell.l1 { background: var(--heat-4); } .mneme-heatcell.l2 { background: var(--heat-3); }
    .mneme-heatcell.l3 { background: var(--heat-2); } .mneme-heatcell.l4 { background: var(--heat-1); }
    .mneme-heatlegend { display: flex; align-items: center; gap: 3px; margin-top: 8px; font-size: 10.5px; color: var(--muted); }
    .mneme-heatlegend .mneme-heatcell { width: 10px; height: 10px; }
    .mneme-sinkchart { display: flex; align-items: flex-end; gap: 4px; height: 96px; margin-top: 12px; }
    .mneme-sinkcol { flex: 1; min-width: 0; display: flex; align-items: flex-end; gap: 2px; height: 100%; }
    .mneme-sinkbar { flex: 1; min-width: 0; border-radius: 4px 4px 0 0; min-height: 1px; }
    .mneme-sinkbar--added { background: var(--sink-added); }
    .mneme-sinkbar--merged { background: var(--sink-merged); }
    .mneme-sinklabels { display: flex; gap: 4px; margin-top: 4px; font-size: 9.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .mneme-sinklabels span { flex: 1; min-width: 0; text-align: center; white-space: nowrap; }
    .mneme-sinklegend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 8px; font-size: 10.5px; color: var(--muted); }
    .mneme-sinklegend > span { display: inline-flex; align-items: center; gap: 4px; }
    .mneme-sinklegend b { font-weight: 600; color: var(--fg); font-variant-numeric: tabular-nums; }
    .mneme-sinkdot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
    .mneme-sinkdot--added { background: var(--sink-added); }
    .mneme-sinkdot--merged { background: var(--sink-merged); }
    .mneme-sinkoff { font-style: normal; opacity: 0.75; margin-left: 2px; }
    .mneme-legacy { max-width: 1000px; margin: 0 auto 12px; border: 1px solid var(--border); border-radius: 12px; padding: 12px 16px; background: var(--bg); }
    .mneme-legacy summary { cursor: pointer; font-size: 13px; font-weight: 600; color: var(--fg); }
    .mneme-heatbar { display: flex; height: 6px; border-radius: 999px; overflow: hidden; margin-top: 12px; background: var(--bg-elevated); }
    .mneme-heatbar-seg { min-width: 2px; }
    .mneme-heatbar--hot, .mneme-heatdot--hot { background: var(--warn); }
    .mneme-heatbar--warm, .mneme-heatdot--warm { background: var(--muted); }
    .mneme-heatbar--cold, .mneme-heatdot--cold { background: color-mix(in srgb, var(--fg) 30%, transparent); }
    .mneme-heatdot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
    .mneme-maintrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .mneme-maintlbl { font-size: 12px; color: var(--muted); }
    .mneme-maint-input { width: 80px; }
    .mneme-maintcheck { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 12px; color: var(--fg); cursor: pointer; }
    .mneme-maintwarn { margin-top: 10px; padding: 8px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--danger) 40%, transparent); background: color-mix(in srgb, var(--danger) 8%, transparent); font-size: 12px; }
    .mneme-maintresult { margin-top: 12px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border-soft); background: var(--bg-soft); font-size: 12px; }
    .mneme-dreampill { font-size: 11px; padding: 2px 8px; border-radius: 999px; font-weight: 500; border: 1px solid var(--border); white-space: nowrap; }
    .mneme-dreampill--dsh { color: var(--muted); background: var(--bg-soft); }
    .mneme-dreampill--agy { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, transparent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
    .mneme-btndanger { color: var(--danger); border-color: var(--danger); }
    .mneme-btndanger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger) 12%, transparent); }
    .mneme-btndangerconfirm { background: var(--danger); border-color: var(--danger); color: #fff; }
    .mneme-conflictq { display: flex; flex-direction: column; gap: 10px; }
    .mneme-conflictq-head { display: flex; align-items: center; gap: 8px; }
    .mneme-conflictq-truncated { flex: 1; font-size: 12px; color: var(--muted); text-align: right; }
    .mneme-conflict-empty { border: 1px dashed var(--border); border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
    .mneme-conflict-empty-title { font-size: 12.5px; font-weight: 600; color: var(--fg); }
    .mneme-conflict-empty-body { font-size: 12px; line-height: 18px; color: var(--muted); }
    .mneme-conflict-item { border: 1px solid var(--border-soft); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px; background: var(--bg); }
    .mneme-conflict-reason { font-size: 12px; line-height: 17px; color: var(--muted); }
    .mneme-conflict-simrow { display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--muted); }
    .mneme-conflict-simbar { position: relative; flex: 1; height: 5px; border-radius: 999px; background: var(--bg-elevated); overflow: hidden; }
    .mneme-conflict-simfill { position: absolute; top: 0; bottom: 0; left: 0; border-radius: 999px; background: var(--accent); }
    .mneme-conflict-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    @container (max-width: 560px) { .mneme-conflict-pair { grid-template-columns: 1fr; } }
    .mneme-conflict-side { border: 1px solid var(--border-soft); border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .mneme-conflict-side--a { border-color: color-mix(in srgb, var(--accent) 35%, transparent); background: color-mix(in srgb, var(--accent) 4%, transparent); }
    .mneme-conflict-side--a .mneme-conflict-sidelabel { color: var(--accent); font-weight: 600; }
    .mneme-conflict-side--b { border-color: color-mix(in srgb, var(--warn) 45%, transparent); background: color-mix(in srgb, var(--warn) 5%, transparent); }
    .mneme-conflict-side--b .mneme-conflict-sidelabel { color: var(--warn); font-weight: 600; }
    .mneme-conflict-sidelabel { font-size: 11px; }
    .mneme-conflict-sidetitle { font-size: 13px; font-weight: 600; color: var(--fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mneme-conflict-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11px; line-height: 16px; color: var(--muted); }
    .mneme-conflict-metaval { color: var(--fg); }
    .mneme-conflict-metaid { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; user-select: all; }
    .mneme-conflict-snippet { font-size: 12px; line-height: 17px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .mneme-conflict-diff { font-size: 12px; line-height: 18px; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
    .mneme-conflict-diff--full { display: block; -webkit-line-clamp: unset; max-height: 28em; overflow-y: auto; }
    .mneme-conflict-text { font-size: 12px; line-height: 18px; color: var(--fg); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 28em; overflow-y: auto; }
    .mneme-conflict-mark { border-radius: 4px; padding: 0 1px; }
    .mneme-conflict-mark--del { background: color-mix(in srgb, var(--danger) 16%, transparent); text-decoration: line-through; }
    .mneme-conflict-mark--ins { background: color-mix(in srgb, var(--success) 18%, transparent); }
    .mneme-conflict-missing { font-size: 12px; color: var(--muted); }
    .mneme-badge--frozen { align-self: flex-start; color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); }
    .mneme-conflict-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .mneme-conflict-hint { font-size: 11px; color: var(--muted); margin-right: auto; }
    .mneme-conflict-primary { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 10px; border-radius: 8px; border: none; background: var(--accent); color: #fff; cursor: pointer; font-family: inherit; font-size: 12px; }
    .mneme-conflict-primary:disabled { opacity: 0.55; cursor: default; }
    .mneme-wbhead { margin: 24px auto 10px; font-size: 13px; font-weight: 600; color: var(--fg); max-width: 1000px; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .mneme-wblist { max-width: 1000px; margin: 0 auto; display: flex; flex-direction: column; gap: 6px; }
    .mneme-wbrow { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid var(--border-soft); border-radius: 8px; }
    .mneme-wbdot { flex: none; width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; background: var(--success); }
    .mneme-wbdot--err { background: var(--danger); }
    .mneme-wbmain { flex: 1; min-width: 0; }
    .mneme-wbtitle { font-size: 13px; line-height: 19px; color: var(--fg); }
    .mneme-wbsub { font-size: 12px; line-height: 17px; color: var(--muted); margin-top: 1px; }
    .mneme-wbmemo { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--border-soft); border-radius: 8px; }
    .mneme-wbmemo .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
    .mneme-wbmemo-main { min-width: 0; flex: 1; }

    /* Persona: hand-drawn sticker + tilted paper sheet */
    .persona-wrap { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 24px 36px; max-width: 920px; width: 100%; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    .persona-head { display: flex; align-items: center; gap: 8px; }
    .persona-title { font-size: 15px; font-weight: 700; color: var(--fg); }
    .persona-body { display: flex; gap: 14px; align-items: flex-start; }
    .persona-col { flex: 0 0 180px; display: flex; flex-direction: column; gap: 8px; padding-right: 12px; border-right: 1px dashed var(--border); }
    .persona-pick { border: 1.5px solid transparent; background: transparent; cursor: pointer; font-family: inherit; font-size: 12.5px; padding: 6px 10px; border-radius: 12px 8px 13px 9px; text-align: left; }
    .persona-pick--on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); color: var(--fg); font-weight: 600; transform: rotate(-0.3deg); }
    .persona-note { font-size: 11.5px; color: var(--muted); line-height: 1.5; }
    .persona-sheet {
      flex: 1; min-width: 0; padding: 14px 16px; border: 1.5px solid var(--border);
      border-radius: 16px 11px 15px 9px; transform: rotate(0.14deg);
      background-color: var(--bg-soft); display: flex; flex-direction: column; gap: 8px;
    }
    .persona-label { font-size: 12px; font-weight: 600; color: var(--muted); margin-top: 2px; }

    /* Diary: exact DSH hand-drawn ruled/grid stationery */
    .diary-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 16px 24px 24px; overflow: hidden; }
    .diary-head { flex: none; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .diary-title { font-size: 15px; font-weight: 700; color: var(--fg); }
    .diary-spacer { flex: 1 1 auto; min-width: 0; }
    .diary-books { display: flex; gap: 4px; }
    .diary-book { border: 1.5px solid transparent; background: transparent; cursor: pointer; font-family: inherit; font-size: 11.5px; padding: 2px 8px; border-radius: 10px 7px 11px 6px; color: var(--muted); }
    .diary-book:hover { background: var(--bg-elevated); }
    .diary-book--on { border-color: var(--accent); color: var(--accent); font-weight: 600; }
    .diary-btn { border: 1.5px solid var(--border); background: transparent; border-radius: 13px 9px 14px 10px; cursor: pointer; color: var(--fg); font-family: inherit; font-size: 12px; padding: 3px 11px; }
    .diary-btn:hover { background: var(--bg-elevated); }
    .diary-btn--primary { border-color: var(--accent); color: var(--accent); }
    .diary-nav { flex: none; display: flex; gap: 6px; flex-wrap: wrap; border-bottom: 1px dashed var(--border); padding-bottom: 8px; }
    .diary-agent { border: 1.5px solid transparent; background: transparent; cursor: pointer; font-family: inherit; font-size: 12px; padding: 3px 10px; border-radius: 12px 8px 13px 9px; color: var(--muted); }
    .diary-agent:hover { background: var(--bg-elevated); }
    .diary-agent--on { border-color: var(--accent); color: var(--accent); font-weight: 600; }
    .diary-meta { flex: none; font-size: 11.5px; color: var(--muted); display: flex; gap: 6px; }
    .diary-body { flex: 1; min-height: 0; display: flex; gap: 12px; overflow: hidden; }
    .diary-list { flex: 0 0 112px; display: flex; flex-direction: column; gap: 3px; overflow-y: auto; padding-right: 4px; border-right: 1px dashed var(--border); }
    .diary-day { text-align: left; border: 0; background: transparent; cursor: pointer; font-family: inherit; font-size: 12px; line-height: 18px; padding: 4px 8px; border-radius: 9px 7px 10px 6px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .diary-day:hover { background: var(--bg-elevated); }
    .diary-day--on { background: var(--bg-elevated); color: var(--fg); font-weight: 600; transform: rotate(-0.3deg); }
    .diary-paper {
      flex: 1; min-width: 0; overflow-y: auto; padding: 14px 18px;
      border: 1.5px solid var(--border); border-radius: 16px 11px 15px 9px; transform: rotate(0.18deg);
      background-color: var(--bg-soft);
    }
    .diary-paperhead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1px dashed var(--border); }
    .diary-papername { font-size: 13px; font-weight: 600; color: var(--accent); }
    .diary-paperdate { font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .diary-text {
      min-height: calc(100% - 34px); word-break: break-word;
      font-family: Georgia, "Times New Roman", "Songti SC", "Noto Serif SC", serif;
      font-size: 14px; line-height: 26px; color: var(--fg);
    }
    .diary-paper--ruled .diary-text { background-image: repeating-linear-gradient(to bottom, transparent 0 25px, var(--rule) 25px 26px); background-size: 100% 26px; background-repeat: repeat; }
    .diary-paper--grid .diary-text { background-image: radial-gradient(circle at 50% 50%, var(--rule) 0 0.08em, transparent 0.1em); background-size: 26px 26px; background-repeat: repeat; }
    .diary-text .diary-p { margin: 0 0 26px; }
    .diary-text .diary-p:last-child { margin-bottom: 0; }
    .diary-text .diary-h1, .diary-text .diary-h2, .diary-text .diary-h3 { margin: 0 0 13px; font-family: inherit; font-weight: 600; line-height: 26px; color: var(--fg); }
    .diary-text .diary-ul { margin: 0 0 26px; padding-left: 22px; }
    .diary-text .diary-ul li { line-height: 26px; }
    .diary-empty { padding: 14px 0; font-size: 12px; color: var(--muted); }
    .diary-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; padding: 1px 5px; border-radius: 4px; background: var(--bg-elevated); }

    /* Affective: exact DSH white-canvas clean rows */
    .affective-wrap { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 24px 36px; }
    .affective-wrap > * { max-width: 720px; margin-left: auto; margin-right: auto; }
    .affective-head { margin-bottom: 10px; }
    .affective-title { font-size: 14px; font-weight: 600; color: var(--fg); }
    .affective-sub { font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.5; }
    .affective-filterbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
    .affective-filterbar .input { flex: 1; min-width: 140px; height: 34px; }
    .affective-group { margin-top: 6px; }
    .affective-grouphead { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--muted); margin: 10px 0 6px; }
    .affective-groupcount { font-weight: 400; font-variant-numeric: tabular-nums; }
    .affective-list { display: flex; flex-direction: column; gap: 8px; }
    .affective-row {
      border: 1px solid var(--border); border-radius: 8px; padding: 10px 14px;
      background: var(--bg); display: flex; flex-direction: column; gap: 4px;
    }
    .affective-row--trait { border-color: color-mix(in srgb, var(--accent) 45%, transparent); }
    .affective-main { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; }
    .affective-person { font-weight: 600; color: var(--fg); }
    .affective-arrow { color: var(--muted); }
    .affective-target { color: var(--fg); }
    .affective-emotion { flex: none; font-size: 13px; line-height: 20px; font-weight: 600; border: 1px solid var(--border); border-radius: 999px; padding: 0 9px; }
    .affective-emotion--a1 { color: var(--affect-1); border-color: color-mix(in srgb, var(--affect-1) 40%, transparent); }
    .affective-emotion--a2 { color: var(--affect-2); border-color: color-mix(in srgb, var(--affect-2) 40%, transparent); }
    .affective-emotion--a3 { color: var(--affect-3); border-color: color-mix(in srgb, var(--affect-3) 40%, transparent); }
    .affective-emotion--a4 { color: var(--affect-4); border-color: color-mix(in srgb, var(--affect-4) 40%, transparent); }
    .affective-emotion--a5 { color: var(--affect-5); border-color: color-mix(in srgb, var(--affect-5) 40%, transparent); }
    .affective-flag { font-size: 12px; font-weight: 400; color: var(--muted); }
    .affective-meta { font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .affective-why { font-size: 12px; color: var(--muted); line-height: 1.5; margin-top: 2px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
    .affective-why:focus { -webkit-line-clamp: unset; display: block; overflow: visible; }
    .affective-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
    .affective-btn { height: 26px; padding: 0 9px; font-size: 12px; border-radius: 8px; background: var(--bg); }
    .affective-note { font-size: 11.5px; color: var(--muted); }
    .affective-empty { font-size: 12px; color: var(--muted); line-height: 1.6; padding: 12px 0; }
    .affective-empty--hero { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 28px 0; text-align: center; }
    .affective-empty--error { color: var(--danger); }
    .affective-foot { margin-top: 16px; display: flex; flex-direction: column; gap: 8px; }
    .affective-journal { display: flex; flex-direction: column; gap: 4px; }
    .affective-journalrow { display: flex; align-items: baseline; gap: 8px; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }

    /* Settings: quiet stacked boxed cards */
    .set-wrap { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 24px 48px; }
    .set-inner { max-width: 720px; margin: 0 auto; }
    .set-grouphead { font-size: 12px; font-weight: 600; color: var(--muted); margin: 20px 0 10px; }
    .set-grouphead:first-child { margin-top: 4px; }
    .set-card { border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 10px; background: var(--bg); }
    .set-title { font-size: 14px; font-weight: 600; color: var(--fg); margin-bottom: 4px; }
    .set-desc { font-size: 12.5px; color: var(--muted); margin-bottom: 12px; }
    .set-row { display: flex; align-items: flex-start; gap: 10px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 8px; }
    .set-idx { flex: none; width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--border); color: var(--muted); font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
    .set-ruletext { flex: 1; min-width: 0; font-size: 13px; line-height: 20px; color: var(--fg); word-break: break-word; }
    .set-del { flex: none; opacity: 0.45; border: none; background: transparent; color: var(--muted); cursor: pointer; font-size: 14px; padding: 0 4px; border-radius: 6px; }
    .set-row:hover .set-del { opacity: 1; }
    .set-del:hover { color: var(--danger); background: var(--bg-soft); }

    /* Magpie & Hindsight fallback views */
    .list { display: flex; flex-direction: column; gap: 8px; padding: 14px 20px; overflow-y: auto; }
    .card { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
    .card.clickable { cursor: pointer; }
    .card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .badges { display: flex; gap: 6px; flex-wrap: wrap; }
    .badge { font-size: 11px; padding: 2px 7px; border-radius: 999px; background: var(--bg-soft); color: var(--muted); }
    .card-title { font-weight: 600; font-size: 13.5px; }
    .card-body { white-space: pre-wrap; word-break: break-word; line-height: 1.55; font-size: 12.5px; }
    .page-viewer { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin: 12px 20px; overflow-y: auto; }
    .page-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .page-content { white-space: pre-wrap; font-family: inherit; margin: 0; line-height: 1.55; }
  `;
  document.head.appendChild(style);
}

app.ontoolresult = (params) => {
  const sc = params.structuredContent as { mneme?: MnemeState; magpie?: MagpieState; hindsight?: HindsightState } | undefined;
  if (sc?.mneme) state.mneme = sc.mneme;
  if (sc?.magpie) state.magpie = sc.magpie;
  if (sc?.hindsight) state.hindsight = sc.hindsight;
  state.loading = false;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  injectStyles();
  document.body.innerHTML = '<div id="root"></div>';
  render();
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  await refreshMneme(false);
  setInterval(() => {
    void silentRefreshMneme();
  }, 5000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void silentRefreshMneme();
  });
  window.addEventListener('focus', () => {
    void silentRefreshMneme();
  });
}

init();
