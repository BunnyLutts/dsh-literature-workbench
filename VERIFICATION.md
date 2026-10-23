# 验收记录

## 1.0.0：简化重写与真实环境验收（2026-10-23）

**目标**：在保留六项能力（复用 nature-skills 检索/下载、分类与总结、Obsidian 库、简单架构、DSH 插件、交互改进）的前提下，替换 0.3.3 的复杂实现。

### 相对 0.3.3 删掉的组件

| 删除项 | 原因 |
|---|---|
| `literature-research` 受限预设 | 预设禁止 shell，导致 nature-skills 的下载脚本无法运行；普通会话已可完成全流程 |
| 审批/网页两步确认协议、审计 Kv 回执、会话绑定 | 面板操作就是用户直接操作；不再需要桥接模型审批 |
| Python 核心与固定 argv 子进程 | 纯 JavaScript 文件读写即可，少一门语言和一层进程 |
| 多库 `library_root`、`projectRoots`、`@skills` 资源命名空间 | 单库 + 普通会话技能加载足够 |
| 项目/关联/阅读稿/归档的多层数据模型 | 改为 `papers / notes / assets / exports` 四个目录 |

**规模**：0.3.3 ≈ 3,400 行 JS + 1,400 行 Python + 220+ 项测试；1.0 ≈ 1,500 行 JS + 24 项测试，分发包 8 个文件 / 24 KB。

### 自动化测试

- `npm test`：core **12**、plugin **7**、client transport **4**、packaging **1**，共 **24/24 通过**。
- packaging 测试真实执行 `npm pack`，把 tarball 解包到临时目录后导入 `ui.js` / `core.js`，确认分发包可独立运行、只含白名单文件、client 模块格式与 patch 正确。
- core 测试覆盖：建库校验、去重更新、citekey 稳定、用户笔记与未知小节保留、证据原文核对、PDF 复制不覆盖、笔记不覆盖、BibTeX 筛选与幂等、路径逃逸拒绝、损坏配置报错。
- plugin 测试覆盖：7 工具注册、参数校验、只读会话拒写、`/literature` 命令、RPC 路由的浏览器 Peer 校验与信封校验、技能解析。
- client 测试锁定 `connection.rpc.call` 的结果契约（`{ok,value}` / `{ok,error}`）与传输错误映射。

### 真实环境验收（已安装的插件）

1. **安装与热加载**：`npm run bundle` → 插件管理器安装 1.0.0，替换 0.3.3。宿主条目 `include:literature-workbench` `fiberPhase=active`，旧的 `include:preset-literature-research` 已消失（条目总数 225 → 224）。
2. **随包技能**：会话技能目录出现 `literature-workbench`，说明 `ctx.skills.register` 生效，无需预设。
3. **客户端资源**：`/?token=…` 换取 cookie 后，`__DSH_BOOT__` 图包含 `@local/dsh-literature-workbench` 客户端条目；`plugins/??…client.js` 返回 200，内容为新的手写面板。
4. **RPC 路由**：未认证 `POST /api/literature-workbench.rpc` → 401；同源认证请求 → 200，`status` 与面板使用的 `list {limit:200}` 都返回正确结构。
5. **浏览器面板验证（headless Chromium 155 + 真实宿主，非夹具）**：
   - 打开侧栏「文献工作台」后，面板正确渲染真实库路径与 0/0/0/0 统计，四个标签页（文献库、收录/更新论文、写笔记、设置）全部渲染，浏览器无异常、无 console error/warning。
   - 通过面板完成一次写入链路：切到临时库 `/tmp/lw-panel-e2e/Vault` → 表单保存一篇虚构论文（`panel-check` 主题）→ 保存一条笔记 → 文献库视图显示「1 论文 / 1 已总结 / 1 笔记 / 1 主题」并可打开详情 → 导出 BibTeX（1 条）→ 切回真实库。
   - 磁盘核对：临时库生成 `Literature/papers/PaperndPanel.md`、`Literature/notes/Panel-E2E-Note.md`、`Literature/exports/references-14efa9ad51f4.bib`，原有 `personal.md` 未动；真实库仍为 0 篇论文。
   - 真实浏览器点击曾暴露一个真实缺陷并已修复：宿主 RPC 路由最初返回业务信封 `{ok,data}`，而 `connection.rpc.call` 要求 Connection 结果契约 `{ok,value|error}`，面板显示 `INVALID_RESPONSE`；修正宿主与客户端并补 transport 单测后重新打包安装，面板无错误。
6. **真实文献端到端**（隔离临时库 `/tmp/lw-v2-e2e/Vault`，通过实际安装的 7 个工具执行）：
   - `literature_setup` 接入临时 Obsidian 库，创建四个目录。
   - 用此前 `nature-academic-search`（OpenAlex 回退脚本，preflight PubMed/CrossRef/arXiv 3/3 可达）检索并用 arXiv API 核对的两篇真实论文：
     * Lewis et al. 2020, arXiv:2005.11401（全文 PDF 从 arXiv 下载，19 页）
     * Liu et al. 2023, arXiv:2307.03172（仅摘要）
   - `literature_save_paper` 写入元数据、`topics`、总结、方法、局限、相关性、`claims`，并把 PDF 复制到 `Literature/assets/Lewis2020Retrieval.pdf`。证据核对真实生效：首次提交的 evidence 与摘要措辞不一致（`state of the art` vs `state-of-the-art`）被 `EVIDENCE_NOT_FOUND` 拒绝，改为逐字原文后通过。
   - `literature_save_paper` 局部更新（改 venue）保持同一 `paper_id`/`citekey`，保留 DOI/arXiv/PDF/claims 与手写的「我的笔记」。
   - `literature_save_note` 保存「RAG 与长上下文：方法/评测分类与证据范围」专题笔记。
   - `literature_export_bibtex`（按主题 RAG）生成含 1 条真实条目的 `.bib`。
   - 已有个人笔记 `我的笔记.md` 未被修改；没有创建 `.stignore`。
7. **最终配置**：`literature_setup` 已把库切回用户的真实 Obsidian 库 `/mnt/c/Obisidian/MyVault`，只新增 `Literature/{papers,notes,assets,exports}`，旧的 `00-config`、`10-raw` 等目录保持原样、当前论文数为 0。

### 2026-10-23 补充修复：随包技能加载失败

另一个会话里 `skill literature-workbench` 报错，随后助手自行猜了 `~/.agents/skills/literature-workbench/SKILL.md` 去 `read`，于是出现 "not found"。

- **根因**：`ctx.skills.register` 只默认 `provider`/`invocation`，`source` 没有默认值；注册对象缺 `source` 时，发现阶段能列出技能，但加载阶段被 `validateDefinition` 拒绝（`loaded skill "…" source must be a string`）。
- **"not found" 不是真实缺失**：该路径从未属于本插件；随包技能在 `skill/literature-workbench/SKILL.md` 内，只应通过 `skill` 工具加载，不应按文件路径读取。
- **修复**：注册时补 `source: 'bundled'`，并在 plugin 测试中断言 `name/description/source/provider/content` 均为字符串；重新打包安装后 `skill literature-workbench` 正常返回技能正文。

### 仍未验收 / 边界

- 用户当前打开着的页面还是旧客户端，需要刷新一次才会加载新面板（服务端资源、图条目、面板渲染与写入均已验证）。
- 机构订阅 / CNKI 下载依赖 `nature-downloader` 的本机配置（机构入口、浏览器会话、API Key），插件不代替配置，也不绕过付费墙。
- BibTeX 只是机械拼装已有元数据，不联网核验。

## 0.3.3 基线（已归档）

0.3.3 通过了真实网页确认、真实文献端到端与 123/177 测试；其验收细节见 [`docs/legacy/VERIFICATION-0.3.3.md`](docs/legacy/VERIFICATION-0.3.3.md)。1.0 用 `git tag v0.3.3` 保留可回退版本。
