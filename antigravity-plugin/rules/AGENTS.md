# Global Memory Rules

- 主力记忆系统为 **Mneme**（由本插件提供的 `mneme` MCP 服务），`hooks.json` 的 `PreInvocation` 钩子会在每轮对话自动注入 `<mneme_context>`（包含 Mneme 全局规则、用户画像与语义召回记忆）。
- 开始复杂任务或涉及历史决策、项目背景的操作前，若 `<mneme_context>` 未覆盖，主动调用 `memory_search` 补充检索。
- 结束有价值的回复前，主动调用 `memory_save` 保存记忆（保持简短精炼，避免纯客套）：
  1. 长期偏好、工作流规则、踩坑经验或重要背景事实（`preference` / `constraint` / `pitfall`）。
  2. 完成一次任务、问题排查、技术选型或得出明确结论（`decision` / `project`）。
  3. 有价值的讨论主题、待办意图或上下文延续（`history`）。
