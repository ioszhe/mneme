# Mneme Antigravity Plugin (`memory-viewer`)

为 **Google Antigravity** 提供完整的 **Mneme** 跨会话长期记忆适配，将 MCP 服务、每轮对话自动召回 Hook、行为规范、离线做梦巩固（Dream Takeover）与侧边栏可视化面板打包为单一开箱即用插件。

## 包含能力

- **Memory Viewer 侧边栏可视化面板**（`mcp_config.json` -> `memory`）
  - 参照 DSH Mneme 原版视觉规范：按记忆类型区分色调、星级重要度、悬停编辑/置顶/归档/删除、分段筛选与 5 秒静默自动刷新
  - **7 个视图**：总览（记忆库列表）、日记本（Diary 分桶与纸张模式）、时间线、实体图谱、图分析、冲突治理、系统状态（含向量/索引维护与做梦离线接管控制）
  - 可选集成 Magpie Memory 与 Hindsight（未安装本地服务时自动隔离，不影响 Mneme 主功能）
- **Mneme MCP 服务自动托管**（`mcp_config.json` -> `mneme`）
  - 通过 `bin/mneme-mcp.mjs` 自动检测并拉起 `dsh-mneme-serve`，共享 `~/.dsh/memory/memory.db`
- **PreInvocation 记忆自动注入**（`hooks.json`）
  - 通过 `bin/mneme-preinvocation-hook.mjs` 在每轮提问前向模型注入 `<mneme_context>`（全局规则、用户画像与语义召回记忆），HTTP 不可达时自动降级直读 SQLite
- **做梦巩固离线接管**（`src/dream-takeover.mjs` / `bin/mneme-dream-takeover.mjs`）
  - 当检测到宿主桌面端（DSH NEXT）未运行时，每 15 分钟自动巡检或通过面板按钮手动触发 `runDream`，共享锁文件互斥防止双写冲突
- **日记自动生成接管**（`src/diary-takeover.mjs` / `bin/mneme-diary-takeover.mjs`）
  - 当检测到 DSH NEXT 未运行且 `diaryEnabled` 开启时，启动 60 秒后补写检查并每 15 分钟自动巡检生成今日日记；同时合并 Antigravity `manual`/`mcp` 来源记忆素材，面板支持手动「写今日日记 / 补记一篇」
- **内置行为规范**（`rules/AGENTS.md`）
  - 插件启用时自动生效，指导 Agent 在复杂任务前检索记忆、结束后沉淀关键决策与偏好

## 安装与构建

### 前置要求

- Node.js >= 22（需支持内置 `node:sqlite`）
- 已初始化的 Mneme 数据目录（默认 `~/.dsh/memory`，或通过 `MNEME_MEMORY_DIR` 指定）

### 方式一：从仓库链接安装（推荐，方便后续 `git pull` 更新）

```bash
git clone https://github.com/ioszhe/mneme.git
cd mneme/antigravity-plugin
npm install
npm run build
ln -s "$(pwd)" ~/.gemini/config/plugins/memory-viewer
```

### 方式二：复制到 Antigravity 插件目录

```bash
cp -R mneme/antigravity-plugin ~/.gemini/config/plugins/memory-viewer
cd ~/.gemini/config/plugins/memory-viewer
npm install
npm run build
```

> 若此前在 `~/.gemini/config/mcp_config.json`、`~/.gemini/config/hooks.json` 或 `~/.gemini/config/GEMINI.md` 中手动配置过旧版 `mneme`，建议移除重复项，避免与插件托管的实例冲突。

## 环境变量说明（均可选）

| 变量名 | 说明 | 默认值 |
| --- | --- | --- |
| `MNEME_MEMORY_DIR` | Mneme 数据库与日记目录 | `~/.dsh/memory` |
| `MNEME_URL` / `MNEME_TOKEN` | 指定外部 `dsh-mneme-serve` 地址与认证 Token | 读取 `user_settings.external_api`（默认 `127.0.0.1:8790`） |
| `MNEME_DREAM_API_KEY` | 离线做梦模型密钥（回退 `OPENAI_API_KEY` -> `MAGPIE_GATEWAY_KEY` -> `~/.dsh/.env`） | — |
| `MNEME_DREAM_BASE_URL` | 离线做梦 OpenAI 兼容接口地址（回退 `OPENAI_BASE_URL` -> `~/.dsh/settings.yaml`） | `http://127.0.0.1:3425/v1` |
| `MNEME_DREAM_MODEL` | 离线做梦使用的模型 ID | `group/gemini` |
| `MNEME_DREAM_PROVIDER` | 做梦运行日志显示的 Provider 标识 | `magpie` |
| `HINDSIGHT_API_URL` | 可选 Hindsight 服务地址 | `http://127.0.0.1:9077` |
| `MAGPIE_BIN` | 可选 Magpie 客户端可执行路径 | `/Applications/magpie.app/Contents/MacOS/magpie` |

## 手动命令行工具

```bash
# 查看离线做梦当前阈值与接管状态
node bin/mneme-dream-takeover.mjs --status

# 手动立即执行一次做梦巩固（仅 DSH 未运行时执行）
node bin/mneme-dream-takeover.mjs --force

# 查看日记接管状态与今日是否已写
node bin/mneme-diary-takeover.mjs --status

# 手动立即生成或补记今日日记（仅 DSH 未运行时执行）
node bin/mneme-diary-takeover.mjs --force
```
