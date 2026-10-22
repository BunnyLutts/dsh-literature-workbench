# 验收记录

## 2026-10-23：真实文献端到端验收（检索 → 全文下载 → 分类总结 → 确认归档 → Obsidian → BibTeX）

在隔离目录 `/tmp/lit-real-e2e`（临时 root + 临时 Obsidian 库，不触碰用户真实 vault、不写入真实库）用已安装的 0.3.3 插件完成一次真实文献全链路，补齐此前"真实数据库/API 检索、合法全文获取尚未端到端验收"的空缺。

**检索与下载（复用 nature-skills）**

- `nature-academic-search` 的 preflight：PubMed E-utilities、CrossRef REST、arXiv API **3/3 可达**。
- 用该技能的 No-MCP 回退 `scripts/academic_search.py`（OpenAlex）以 `"retrieval augmented generation knowledge intensive NLP"` 检索，命中真实论文 *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*；元数据再由 arXiv API 核对。
- 从 arXiv 下载两篇 OA PDF：`2005.11401v4`（19 页）与 `2307.03172v3`，放入 `<vault>/Literature/90-assets/papers/`；`pdftotext -layout` 提取正常。

**插件工具写入（全部经真实已安装插件，`library_root` 指向临时库）**

| 步骤 | 工具 | 实际结果 |
|---|---|---|
| 建库 | `literature_setup` | 临时 root 初始化成功，`vault_mode=standalone` |
| 接入已有库 | CLI `save-settings`（适配器路径） | 接入临时 Obsidian 库后 `vault_mode=attached`，资料进入 `<vault>/Literature/`，`state/` 留在库外 |
| 论文身份 | `literature_save_candidate` ×2 | 真实标题/作者/年份/arXiv ID/摘要/`topics`；`paper_id` `p-8fc39e0e…`、`p-9dbf664b…` |
| 总结 | `literature_save_reading` | RAG 为 `full_text`（证据逐字取自 PDF 第 1 页，locator `p.1`）；Lost in the Middle 为 `abstract_only`（证据取自 arXiv 摘要，locator `abstract`）。均通过"引文存在于来源"校验 |
| 项目与关联 | `literature_save_project`、`literature_link_project` ×2 | `relation=method` / `baseline`，绑定项目版本 `project-065a9445…` |
| 分类/简报 | `literature_save_digest` | 按"方法类 / 评测类"分类，写明证据范围与"不做跨论文数值排序" |
| 归档准备 | `literature_prepare_archive` ×2 | 返回预览、目标、哈希与 15 分钟计划 |
| 模型侧归档 | `literature_archive` | 审批 `never` 下返回 `APPROVAL_DENIED`（fail closed，未写库，符合预期） |
| 交互确认归档 | CLI `/dev/tty` 真实确认（同 `tests/e2e_flow.py` 路径） | 两份计划输入完整计划编号后归档成功，生成 `Literature/20-papers/p-*.md` |
| 引用导出 | `literature_export_bibtex`（`project_id` 筛选） | 生成 2 条 BibTeX |

**结果核对（临时库）**

- Obsidian 笔记 frontmatter 含真实 `topics`、`citekey`（`Lewis2020Retrieval` / `Liu2023Lost`）、`aliases`、`[[citekey]]`、bibtex 代码块、阅读草稿来源、PDF 相对链接与来源 SHA256；`status=skimmed`。
- `literature_status`：candidate **2** / archived **2** / reading **2** / project **1** / link **2**，`sync_conflicts: []`，`can_write: true`。
- `literature_read`（`paper_id`）返回候选、阅读稿、引用与项目关联；`literature_list`（`project_id`）返回 2 篇并报告 `project_ids`。
- 已有个人笔记 `我的笔记.md` 未被修改，未创建 `.stignore`，未迁移任何既有资料。
- 回归：Python **123 通过（12 subtests）**；JavaScript **177 项中 160 通过、17 跳过、0 失败**；`tests/e2e_flow.py` 全部 PASS。

**结论与仍未验收**

要求 1（复用 nature-skills 搜索与下载）与要求 2（分类 + 总结）已有真实数据、真实 PDF、真实归档产物的端到端证据；要求 3/5 的接入与插件装载维持此前验收。仍未验收：付费/机构来源（CNKI、出版社 API）、移动端同步、以及真实浏览器里点击"归档"（浏览器确认协议已由 `setup` 点击验收，归档走同一 RPC 协议但尚未由用户点击）。临时目录可用 `rm -rf /tmp/lit-real-e2e` 清理。

## 2026-10-23：0.3.3 真实网页确认流程验收通过（用户完成点击）

用户在实际 3080 页面完成一次“预览接入现有 Obsidian 库 → 确认一次”，`literature_setup` 成功执行。这是本任务真正的端到端验收，不再只是夹具或 HTTP 探测。

链路证据：

- 预览阶段不写库：确认前临时目录不存在，正式库计数为 0。
- 确认阶段返回成功；审计单元 `literature_workbench_user_confirmations` 的 `receipts` 表出现两条记录（`confirmed` 于 16:46:17.094Z、`completed` 于 16:46:17.595Z，`ok:true`），二者 `intent_sha256` 同为 `d6397b33…7e53`，均含 `authorization_source: authenticated-browser-user` 与同一 session，**不含确认令牌或完整预览**。
- `settings.json` 写入 `{"vault":"/mnt/c/Obisidian/MyVault","version":1}`；`vault_mode` 由 `standalone` 变为 `attached`。该接入由用户本人点击确认，事后已明确答复“保留接入”。
- 实际写入仅限受管理结构：`MyVault/Literature/{00-config,10-raw/…,20-papers,30-notes,40-topics,90-assets/papers,99-exports}` 与 `00-config/topics.json`；个人笔记未动、未创建 `.stignore`、未写入任何论文（候选/归档/阅读/项目仍为 0）。

另修复一个只有真实确认才会暴露的问题：审计 Kv 单元名 `literature-workbench-user-confirmations` 被 `dsh-storage` 拒绝（`UNIT_NAME_RE = /^[a-z][a-z0-9_]*$/`，连字符非法，报 `invalid unit name`），首轮确认因此返回 `CONFIRMATION_AUDIT_UNAVAILABLE` 且未授权写入。改名 `literature_workbench_user_confirmations` 后用最小探针在真实宿主验证 `kv.open`/`loadAll`/`putRecord` 往返成功，探针单元与目录已删除。版本升至 **0.3.3**，JavaScript **177/177**、Python **123/123**。

0.3.2 已修的两个真实缺陷（均先由用户点击暴露，再读宿主源码定位）：

1. `/api` 404：`dsh-api-gateway` 独占该共享通道的唯一拦截器，我们的 `rpc.intercept('/api')` 注册失败，路由从未挂载。最终改用 `ctx.connection.fetch.register()` 注册 3 条精确 `/api/literature-workbench.*` POST 路由（精确路由先于网关拦截器匹配），每路由自行 `connection.admit()` 并绑定 `browserPeer`。
2. `rpc.handle` 在真实宿主不可用（`cannot get property "webServer" without inject`），已由探针证伪并放弃。

**剩余风险与边界：** 本机 `danger-full-access` + 审批 `never` 下网页确认可用；`workspace-write` 仍要求 root 与 vault 都在会话工作区内，超出即拒写且不预览。原生工具换库/归档仍走 ApprovalService，`never` 或无活动回合会被拒。浏览器 Peer 身份不等于物理人工动作证明；固定 Python 子进程仍靠手工校验，无 OS `sandbox.confine`。

## 2026-10-23：0.3.1 → 0.3.2 修复真实点击暴露的 RPC 通道冲突（端点在活宿主已验证）

0.3.0 部署后用户刷新页面，面板与权限/库位置正常出现，但点击“预览接入现有 Obsidian 库”返回 `REQUEST_FAILED / transport failure for /api/literature-workbench.prepare: HTTP 404`。自动测试未发现，因为测试夹具实现了 `connection.rpc.intercept('/api', …)` 并假定成功。

实际根因（读已安装 Host 源码确认）：`dsh-api-gateway` 构造时就调用 `connection.rpc.intercept("/api", …)` 独占该共享通道，而 `HostConnectionService.registerInterceptor` 每通道只允许一个拦截器，冲突抛 `shared RPC channel "/api" already has an interceptor`；共享 Fetch 处理器无匹配拦截器时直接返回 404。我们的注册失败，路由从未挂载，业务代码没有执行。

0.3.1 先尝试 `connection.rpc.handle(专用通道)`，但最小探针在真实宿主上证明该接口不可用：即使插件显式 `inject: ['connection','webServer']`，调用仍抛 `cannot get property "webServer" without inject`（`rpc.handle` 依赖调用方 scope 之外的 `webServer`）。0.3.1 因此未生效。

0.3.2 最终方案：用公开的 `ctx.connection.fetch.register()` 注册 **3 条精确 `/api` 路由**（`/api/literature-workbench.prepare|confirm|cancel`，仅 POST，buffered）。精确路由在同一 pathname 上先于网关拦截器匹配，因此不改网关、不抢共享通道、不扩大权限。每条路由自行 `connection.admit(request)` 取得可信 Peer，并要求 `peer === connection.browserPeer`（API/移动 Peer 虽同为 owner 但对象不同，返回 403），再校验 `{type:'client-request', rpcId, method, payload}` 信封、回显 `rpcId` 并返回 `{type:'server-response', result}`。客户端仍用 `rpc.call('/api', 'literature-workbench.<action>')`，这些端点名不属于网关声明的 Typert 端点。

真实宿主验证（无需重启，管理器应用后 Host 插件热加载）：

- 未认证 `POST /api/literature-workbench.prepare` → 401；带本机进程凭据 → 200。
- `payload: {}` → `INVALID_ARGUMENT`（业务校验执行）；伪造 43 字符确认号 → `CONFIRMATION_INVALID`；对照未知 `/api` 端点仍为 404。
- 以上请求均未创建确认计划、未写库：`/mnt/c/Documents/tmp/literature-gui-acceptance` 仍不存在，正式库候选/归档/阅读/项目仍为 0。
- 探针插件与临时目录已移除。

回归补强：夹具的 `rpc.intercept`/`rpc.handle` 改为抛错，证明实现不依赖这两条被占用/不可用的路径；新增精确路由测试（路径、方法、401/403、信封校验、rpcId 回显、卸载失效）；客户端断言通道为 `/api` 且从不调用 `rpc.intercept`。版本 **0.3.2**，JavaScript **177/177**、Python **123/123** 通过。

**仍未完成：** 真实浏览器点击确认。需用户刷新 3080 页面后在面板重试“预览接入现有 Obsidian 库”，应看到纯文本预览卡片与“确认一次/取消操作”。0.3.0/0.3.1 的失败均属 RPC 挂载问题，不涉及审批策略或文件权限。


## 2026-10-22：0.3.0 权限与用户确认重构（已部署到现有网页，待真实点击验收）

根因有两层：工作区写权限不覆盖默认库；网页普通命令又不能创建 ApprovalService 所需的正式回合，且 `danger-full-access` 默认 `approval: never`。不能用“换成完全权限再等弹窗”解决，也不能把聊天回答当作归档授权。

本次实现：

- 13 个业务工具共同支持可选 `library_root`，只选位置、不扩权；省略保留共享默认，宿主明确固定 root/vault 仍不可绕过。GUI 选择仅作用于该页面，不改模型会话默认库或迁移资料。
- `status.data.access` 返回真实会话策略与不可写原因，界面禁用写入口并提供显式的工作区内库位置选择。只读/越界/未知策略仍停止写入；安全只读保持可用。
- 网页初始化、换库与归档使用可信浏览器专用两阶段协议：纯文本预览，再由用户明确确认/取消。一次性 2 分钟计划绑定 peer、session、实际 root/vault、当前配置、精确 reason/hash；核心归档计划独立为 15 分钟。内部授权只绑定私有执行对象，不接受 JSON 批准字段，不创建伪造的原生审批事件。原生工具仍遵守原有 ApprovalService 策略。
- 用户确认摘要先写宿主 JSON Kv 单元 `literature_workbench_user_confirmations` 的 `receipts` 表，再放行；不保存令牌。确认回执失败不放行；完成回执失败明确提示已完成，不引导重复操作。等待前后仍复查真实文件策略。
- 客户端 prepare/confirm 持有 `sessions.using(..., {source:'controllerOperation'}, ...)` 引用、等待 ready 并传真实取消信号；这不是模型回合。换会话/位置与卸载使旧界面结果失效，取消和失败不自动重试。
- 修复预设标准化误把自动默认 root 传为管理员锁的问题，保留显式固定 root 的锁。persona 为 1425→1474 个 JavaScript 字符单位（非真实 token 计数），没有新增模型工具或通用执行权限。

验证结果：

- 完整 JavaScript **176/176 通过，0 失败、0 跳过**；含真实已安装 Cordis/ToolRuntime/Gateway/CommandRuntime/ClientModuleRegistry，以及真实 ApprovalService 的 `never` 拒绝测试。[完整报告](</mnt/c/Documents/tmp/literature-node-0.3.0-YrXRS7.log>)。
- 完整 Python **123/123 通过**；终端确认另重复 **10/10 通过**。首次完整回归暴露旧预设断言与 PTY EOF/子进程回收可见性的夹具竞态，已分别修正；保留终端拒绝、精确计划确认及文件快照断言，没有改 Python 业务核心。
- 新增权限/确认/预设矩阵在用户指定的 `/mnt/c/Documents/tmp` 独立子目录中执行，包含真实 Python 建库、接入与归档；测试后校验路径再清理。完整遗留回归沿用其既有隔离临时位置；正式文献库未写入测试数据。
- peer、Kv 和纯客户端协议测试有明确标注的边界 fixture；不是实际浏览器点击或物理人工身份验证。可信浏览器被攻陷/同 UID 恶意 Host 代码不在该隔离保证内；固定 Python 子进程仍是手工权限/路径检查，没有新增 OS `sandbox.confine`。
- `npm run bundle` 与分发文件校验通过，包含新授权/确认模块，不包含测试、诊断与文献数据。[0.3.0 安装包](<dsh-plugin/dist/local-dsh-literature-workbench-0.3.0.tgz>)；内容寻址入口 `ui-entry-7ca9cb0abb557963.js`。

**部署与分发核验（已获用户明确许可）：** 23:55 管理器因空 `registry` 参数报 `operation-error`，未改动插件；改用本地包默认 registry 后返回 `applied`，`@local/dsh-literature-workbench` 由 0.2.2 链接包替换为 0.3.0 `.tgz`，未产生构建脚本批准。升级后服务未自动重启，旧进程仍分发 0.2.2（源包 0.2.2、rev `62d2782dc983`、sha256 `73a67ff4…3ae3`、34039 字节、无确认传输），因此按许可重启原有 `dsh-web.service`：2026-10-23 00:16:03 +08:00，原 PID 972118 → **1014504**，`NRestarts=0`（人工 restart），仍为原 3080 地址，未启动替代服务器或改服务配置。

重启后同一只读探针再验证实际 `clientModules.fetchBundle()` 响应：源包 **0.3.0**、HTTP 200、rev **`5ddea6f2bd2e`**、sha256 **`b70111cd…24e7`**、**43756** 字节，注入声明含 `connection`，并包含 `createHumanTransport` 与会话租约分支；不再是旧字节。宿主 `Tool.listTools` 确认 13 个 `literature_*` 工具注册且均带可选 `library_root`。探针同时记录运行态 `browserPeer` 为 `principal.kind=owner`、`interactions=answer`、未中止，`connection.rpc.intercept`、`sessionController.resolveAgent` 可用，存储后端为 `json` 且 Kv 可用；这些只证明前置条件，不证明点击。探针未解析 Agent、未调用确认 RPC、未打开 Kv 单元，已从 profile 移除并删除其临时目录。

**装载与前端契约核验（重启后）：** 插件管理器 225 条记录中 `include:preset-literature-research` 与 `include:literature-workbench` 均为 `enabled=true`、`fiberPhase=active`；`journalctl --user -u dsh-web.service` 自 00:16 起只有正常启动与 firewall 提示，没有文献插件/注入相关错误。客户端槽位目录确认 `sidebar.panellist`、`main`、`conversation.view` 存在，前端注册点有效；但 `main` 的 keyDomain 仍只列出 `conversation`，没有 `literature-workbench` 占用者，说明**当前已连接的浏览器页面仍是旧客户端**，新界面尚未挂载。这属预期：需要用户刷新页面。

**仍未完成：** 真实浏览器点击验收。需用户刷新现有 3080 页面，在文献工作台页面执行一次“选择工作区内库 → 生成预览 → 再次确认/取消”，确认卡片只显示纯文本预览与哈希、普通结果区不出现确认编号，并检查写按钮在库越界时禁用、只读读取仍可用。既有会话可能与新预设修订并存，原生工具换库/归档仍受 ApprovalService `never`/无回合限制，这属预期而非浏览器确认失败。

## 2026-10-22：0.2.2 定位到 Host 分发与 Node 链接缓存（当前状态）

用户强制刷新后仍报告相同的 `remote.commands` 注入错误。临时只读诊断插件通过真实 `clientModules.graph()`、`clientPath()`、`fetchBundle()` 取证，发现 **Host 实际分发的仍是最早 0.2.0 暂存目录中的脚本**，其声明仅有 `remote`，没有 `remote.commands`；因此磁盘上 0.2.1 安装文件正确、自动化通过、用户强刷页面，都不能证明当前 Host 已切换产物。

0.2.2 打包改为按完整分发内容生成唯一 `ui-entry-<sha16>.js`，确保包内容变更时 Loader source key 也变化。新增真实 ClientModuleRegistry 测试，复现同一 source key 在换包后仍返回旧 clientPath，再验证新入口会重新解析。完整 JavaScript 回归 **131/131 通过，0 失败、0 跳过**，分发包构建成功。

安装 0.2.2 时曾返回 `application: failed`：新入口被 Node 解析到旧 0.2.0 目录而 `ENOENT`，还存在宿主进程内链接解析缓存。用户明确允许重启后，通过原有 systemd 用户服务 `dsh-web.service` 完成重启；2026-10-22 21:05:54 +08:00 新 PID **972118**，原 PID **192473**，仍监听 `127.0.0.1:3080`，未启动替代服务器、改动服务配置或正式库。

**重启后的实际分发已确认：** 21:05:57 +08:00 临时只读快照记录源包 **0.2.2**、HTTP 200、客户端修订号 **62d2782dc983**，分发内容确实声明 `['slots', 'locale', 'sessions', 'remote', 'remote.commands']`。这次直接验证的是 `clientModules.fetchBundle()` 实际响应，不只是磁盘文件。临时诊断插件已从 profile 卸载，返回 applied、无告警；本机报告已忽略，不作为公开包内容。内容寻址避免默默复用旧元数据，但不保证此 DSH 版本下链接包免重启升级。

重启后首次槽位检查未见文献入口；用户再次强制刷新并实际操作后，错误已变为 `APPROVAL_DENIED / Configuration change not authorized by the host (rejected).`，不再是 `remote.commands` 注入错误，表明请求已进入宿主配置审批环节。当前会话禁用审批提示；该受保护配置修改未授权，已停止，不重试或绕过。随后原生 `literature_status` 只读查询成功：默认库已初始化、standalone 模式，候选/归档/阅读/项目均为 0，无同步冲突。只读查询成功不代表换库或所有 GUI 操作已通过；真实换库与归档仍必须在允许宿主审批的会话中获得本次批准。

### 后续审计：用户没有可操作审批入口，受保护 UI 流程尚未解决

用户指出无法审批。进一步核对真实 `approval` Service 合同及包文档：`request()` 必须位于正式开放回合内；普通 `commands.execute` 不会自行创建回合，故工作台直调配置/归档命令在会话待机时无法构成完整审批流程。此外，默认 `danger-full-access` 预设绑定 `approval: never`，会在交互分发前拒绝请求。已核对 `/permission` 仅接受完整预设名，并不能单独设置审批策略；不能给用户不存在的命令或保证只换会话就可用。

此前“在可审批会话中操作”的建议不完整。需修复受保护 UI 操作的原生会话/审批接入及可用性提示，并验证真实用户答复入口；现有换库/归档 UI 不能视为已交付可用。此次仅做只读诊断，没有更改审批策略、扩大权限、把对话回答当作授权或再次提交已拒绝的配置操作。


## 2026-10-22：0.2.1 修复第二层 `remote.commands` 注入遗漏

用户再次实际操作后报告 `cannot get property "remote.commands" without inject`。此前 0.2.0 的测试用自定义 `TestRemote.commands` 普通对象承载命令，虽然能验证父级 `remote` 注入，但**未覆盖真实网关将命名空间注册为独立 Service 的行为**；此前自动化全绿不能证明这一层依赖正确。

本次客户端同时声明 `remote` 和 `remote.commands`。传输联测不再使用自定义 Remote Service：加载已安装的真实 TypertRegistry、Gateway Client 和 Commands 生成的 `TYPERT_REMOTE` 描述符，并经 `$mount` 创建真正的命名空间 Service。只有底层连接载体使用内存 fixture，最终仍访问真实 CommandRuntime 和 `/tmp` 独立库；没有创建浏览器/DOM 模拟器，没有宣称真实 WebSocket 或人工审批验收。

红测已在未修复声明时准确复现 `cannot get property "remote.commands" without inject`。增加独立负向用例：分别删除父级 `remote` 或子级 `remote.commands`，都必须在发出请求前失败；正常声明时完整临时库调用和 101 项目查询通过。真实网关会把载体断连转换为结构化 `gateway/internal`，对应断言也按真实契约更新。版本更新为 `0.2.1`，避免继续以同一版本号替换不同内容。


本轮完整 JavaScript 回归 **130/130 通过、0 失败、0 跳过**（包含真实网关的父/子命名空间注入用例）。`0.2.1` 打包成功，经插件管理器安装返回 `application: applied`、`warnings: []`。实际页面查询需强制刷新加载新版本后继续验证，不能由安装结果代替。

## 2026-10-22：用户反馈后 `/tmp` 全功能重验（0.2.0 历史记录）

本节优先于下方历史记录。**252 项自动化测试通过：129 JavaScript + 123 Python，零失败、零跳过。实际浏览器控件点击和真实人工批准仍未验收，不能据此声称 GUI 所有功能已通过。**

### 隔离与测试链路

- 新增 [tmp-flow.test.js](dsh-plugin/test/tmp-flow.test.js)：每次使用唯一 `/tmp/literature-plugin-e2e-*`，运行应用命令 → 共享业务服务 → 原生定义 → 真实固定 Python CLI，无 `runCli` 替身。15 个顺序阶段及父测试共 16 项；主流程 107 次命令调用，全部 **13/13** 公共操作均有成功分支。
- 新增 [client-transport.test.js](dsh-plugin/test/client-transport.test.js)：执行 [客户端](dsh-plugin/client.js) 中原样提取的生产传输函数，使用已安装的真实 Cordis 与 CommandRuntime，独立 `/tmp/literature-client-transport-*`。服务由兄弟插件提供，准确复现删除 `remote` 声明时的 `cannot get property "remote" without inject`；保留声明后通过。远程线包采用受控边界 fixture，**不是浏览器或真实 WebSocket 验收**，没有模拟 React/DOM。
- 另建 101 个临时项目，经同一客户端传输函数和真实命令运行时证明：100 条返回截断，总数 101，第 101 项可用查询找回。未知作者数组、业务错误、断连、畸形响应及会话引用释放也覆盖。
- 正式库在开始前、结束后比较文件 SHA-256、大小和修改时间，完全一致；没有改正式库配置、写入测试论文、切换真实 vault、改 Syncthing 或启动替代服务器。成功测试临时目录在精确路径校验后清理。

### 逐项验收矩阵

| 操作 | 临时库结果 |
|---|---|
| `status` / `setup` | 深层不存在目录安全查询、不自动写入；显式幂等初始化；不存在库拒绝；接入/恢复独立模式的成功路径使用测试审批替身 |
| `save-candidate` / `list` | 身份去重不覆盖、查询与项目筛选、空作者、非法参数拒绝 |
| `save-project` / `list-projects` / `link-project` | 项目版本、幂等与不回滚、独立追加关联、跨项目隔离、101 项目搜索 |
| `save-reading` | 元数据固定占位、摘要逐字证据、真实临时全文文件/哈希/编号定位、错误证据拒绝 |
| `save-digest` / `read` | 不可覆盖的范围内简报、论文/项目/引用读取、Unicode 分页、目录穿越与符号链接拒绝 |
| `prepare-archive` / `archive` | 多范围阅读歧义要求显式选择、准确预览/目标/哈希；真实 ApprovalService `never` 拒绝；成功归档仅使用明确标记的测试审批替身；静态快照/重放拒绝 |
| `export-bibtex` | 仅归档条目、项目/论文筛选、内容哈希命名及幂等、未归档条目拒绝 |
| 全部 9 项写操作 | 只读策略下全部拒绝；安全读取后完整临时库指纹不变 |

### 本次修复

- 客户端补全 `remote` 注入；请求传输可独立在真实 Cordis 注入环境测试，并拒绝结构不合法的结果。
- 保存阅读/关联后重新读取打开的论文详情，避免项目关联和归档阅读选项停留在旧值；换库/会话后清理旧详情和筛选。
- 按会话代次隔离请求锁，旧请求不阻塞新会话加载，也不清除新请求的忙碌状态。
- 增加项目查询、总数与截断提示；保留当前选中项目，避免超过 100 项时静默失去入口。
- 作者未知时提交空数组；元数据阅读自动展示固定摘要，禁用其必填校验，避免浏览器拦截提交。

### 复现与未完成边界

在插件目录运行 `DSH_PNPM_ROOT=<已安装的 .pnpm 目录> npm test`；在仓库根运行 `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -v`。完整执行须检查零跳过。`npm run bundle` 已重新生成分发包。

新包经插件管理器安装返回 `application: applied`、`warnings: []`；已核对安装目录内客户端、Host 服务、工具、策略和 schema 与通过测试的源码逐字一致（同版本替换先按安装器要求移除旧包注册，再安装新包；未删除文献数据）。安装后当前页一度未见文献入口；用户随后强制刷新确认按钮出现，实时 `sidebar.panellist` Inspect 也确认 `literature-workbench` 为 active。说明重装后旧页面未重新加载客户端模块；不能只凭 Host 安装成功判断浏览器已更新。

真实宿主的 `never` 策略仍拒绝归档和更换库；自动化中成功授权来自测试替身，不是实际人类批准。没有浏览器控制工具；用户强制刷新后已确认按钮出现，实时 Inspect 确认入口 active，页面内实际操作仍需继续验收；**注册器、命令、CLI 和静态表单接线检查均不能代替真实 GUI 点击、主题、移动端、表单校验与人工批准交互。** 下方历史记录中的终端批准是自动化终端协议测试，也不代表真实人工批准。

## 2026-10-22：0.2.0 一体化插件易用性改进

- 将侧栏页面、会话视图、13 个业务工具、受限预设、单一工作台 Skill 和 Python 核心打包为独立 bundle。UI 与工具共享 Host 操作服务，UI 通过有日志的 `/literature` 命令操作，不全局应用受限预设的守卫。
- 页面覆盖初始化引导、库搜索/状态/项目筛选、候选表单、项目描述与关联、轻量阅读、简报、阅读稿查看、来源文本分页、引用、归档精确预览与 BibTeX 导出。使用宿主主题和中英文 locale，来源与预览只作纯文本渲染。
- 修复首次数据目录不存在导致子进程无法启动，以及多层缺失目录在 workspace-write 下无法安全规范化的问题。配置保存和初始化前分别复查宿主策略；宿主固定 vault 时明确拒绝 UI 覆盖。
- `npm run build` 生成全新完整安装目录；`npm run bundle` 输出可携带 `.tgz`。源码 `npm pack` 拒绝残缺分发。allowlist 排除 `.validation`、私人技能、运行数据和 settings；真实 npm 包在无关目录解包后可运行 CLI、读取说明和加载唯一技能。
- Python 核心 **123/123**；JavaScript/真实宿主 API/打包/命令一致性 **104/104，0 跳过**。覆盖真实空目录首次建库、只读拒写、审批期间降权、固定 vault、内部动作与私有授权参数拒绝、never 审批失败关闭。
- 当前 profile 安装返回 **application: applied，warnings: []**；实时 Client Inspect 确认 `sidebar.panellist`、`main`、`conversation.view` 中 `literature-workbench` 均 active。只读状态检查显示现有库仍 0 篇、无同步冲突；未写入虚构文献、未接入/迁移真实 Obsidian 库、未另开服务器。
- 本次没有浏览器控制工具：**实际点击流程、浏览器控制台与明暗主题外观未做人工/截图验收**。槽位存在仅证明注册成功，不冒充视觉验收。审批关闭不被绕过，需人工批准的归档/换库在当前 never 策略下不可完成。

以下为此前版本验收记录，安装与命令以本节和最新上手说明为准。

## 本次结论：共享书架 + 可接入现有 Obsidian 库 + 可直接引用 + 插件内初始化/配置

文献助手现在支持三种使用位置，且不需要迁移数据：工作台内独立库、**接入人类现有 Obsidian 库**（资料写入 `<vault>/Literature/`，本机状态留在工作台），以及跨工作区只读查询。原生工具由11个扩展为13个：新增 BibTeX 导出，以及把**初始化与配置**搬进插件的 `literature_setup`。归档笔记带 `citekey`/别名，可在 Obsidian 中用 `[[Author2024Keyword]]` 直接引用。

**实现完成不等于当前 GUI 已启用。** 没有修改全局配置、启停现有 DSH 服务、写入任何真实 Obsidian 库或修改 Syncthing。实际库仍是独立空库；接入需要人类在宿主配置里填写库路径。

当前宿主没有持久额外可写目录授权 API。跨工作区可安全查询共享库，但 `config.root` 不是写入授权。推荐在库所在可写工作区的专用会话保存，并从那里读取人类明确登记的外部项目上下文；人类显式选择的全访问会话也是可选方案，插件不会自动提权。人工归档批准不能越过宿主只读或工作区边界。

## 架构与兼容性

三个位置不再混用：

0. **Obsidian 库（可选）**：宿主 `vault` 配置项指向已存在的库根目录；工具只创建/写入其中的 `Literature/` 子树，不创建库、不写 `.stignore`、不动其他笔记；工作台根目录不能位于库内，库也不能位于本机 `state/` 内。
1. **工具代码/Skill**：预设以代码相对路径注册单个随包 Skill。已通过真实宿主验证，可从无关工作区发现，且不把同级其他私人技能一并导出；无需全局安装或每个项目复制 Skill。移动代码时仍须保留随包布局。
2. **共享资料根**：宿主配置固定 `root`，不随会话目录变化。论文 DOI/arXiv/URL 身份独立于项目。同一论文在 A、B 项目中只有一份候选，关联理由分别保存。
3. **项目上下文**：当前项目绑定不可变的会话原始工作区；其他项目只接受宿主人类登记的 `projectRoots`。映射和本机路径不进入共享记录。

最小项目描述按内容生成不可覆盖版本；不同研究问题新增描述版本。关联观察追加保存并绑定描述版本，改变 B 的理由不改 A 或公共书目。阅读稿和简报可绑定项目描述版本，但不隐式建立论文成员关系。这里的版本是研究描述版本，不是 Git/源码快照。

同篇论文的阅读稿跨多个项目范围，或通用稿与项目稿并存时，省略 `reading_id` 会返回 `ambiguous_reading`，不能默认选择另一项目的最新稿归档。指定阅读稿后仍走准确预览与真实批准。

项目配置只返回最小描述、允许文件名和哈希，不自动读取 README 或源码；显式文件读取再执行允许列表检查。无配置时不猜项目身份。新增项目目录延迟创建，旧库查询不需要初始化新目录。

## 已执行验证

验证日期：2026-10-22。环境：Linux，Python 3.14.8，Node.js v26.12.0，DSH 0.2.1-rc.2。当前主机有 `pdftotext`；Python 核心仅用标准库，没有新增第三方运行依赖。

| 验证 | 结果 |
|---|---|
| Python 核心、CLI、伪终端、只读、项目、Obsidian 接入、设置与默认根回归 | **123 项通过** |
| 原生插件、真实 DSH API、资源、设置与 setup 联测 | **89 项通过，0 跳过、0 失败** |
| 合计 | **212 项自动化 + 33 项端到端检查**，保留原有120项回归 |
| 端到端全流程（`tests/e2e_flow.py`，临时 `/tmp` 库） | **33 项通过**：建库→接入 Obsidian→候选→阅读→项目→关联→简报→引用→准备归档→真实终端批准（先拒后准）→BibTeX 导出→只读零写入 |
| 数据根迁移 | 原有空库（0 篇）从仓库内复制到 `~/.local/share/literature-workbench`，`diff -r` 一致后删除仓库副本 |
| Git 仓库 | `git init` + 首次提交 `8253446`，54 个文件、7135 行；工作树干净、无 `vault/`/`state/`/`settings.json` |
| 本地 overlay 隔离组合 | `--dump-config` 退出码0，包含准确预设文件URL |
| 宿主项目映射模板 | 临时替换占位路径后通过隔离配置组合；未启用实际映射或启动服务 |
| 带 `vault` 的 overlay 模板 | 临时库+临时 Obsidian 目录组合通过 `--dump-config`；未写入真实库、未启动服务 |
| 文档协作者示例验证 | 15份JSON解析、23次隔离CLI调用通过；未执行归档，临时库已清理 |
| 实际库只读检查 | 已初始化，0候选、0阅读、0正式记录、0项目、0关联，无同步冲突 |
| 服务与后台作业 | 未启动新服务器，无遗留后台作业 |

负责人独立重跑了两套完整测试、环境版本检查、实际库检查及隔离配置组合，不仅采用协作者结果。虚构测试数据均在临时库或示例目录，不进入实际文献库。

### 新增跨项目/跨工作区覆盖

- 显式库根在不同 cwd 下保持同一论文身份；相同 DOI 重复返回已有 ID，不覆盖首份元数据。
- 两个项目独立关联同一论文；理由追加、重复幂等、旧描述和关联文件内容不变。
- 项目描述版本绑定、范围内相关性查询、筛选后仍报告论文全部项目归属。
- 阅读/简报项目绑定但无隐式成员关系；多个项目阅读稿必须显式选择归档来源。
- 新增查询在真正只读 CLI 通道下不改变文件内容或修改时间；新增写操作同样遵守冲突停止和只读拒绝。
- 真实宿主发现精确随包 Skill 根，无关 cwd 可用、未来同级私人 Skill 不被注册。
- 当前项目 B 与登记项目 A 区分；文献写入会话可读取显式登记项目而不改变工作区或提权。
- 项目配置64KiB、最多16个允许文件、来源1MiB、上下文200KiB上限及 Unicode 分页。
- 配置身份不匹配、路径穿越、隐藏/疑似凭据路径、符号链接、非法编码、二进制、未登记项目拒绝；上下文读取不调用可能写入恢复事件的工作目录服务。
- `projectRoots` 仅宿主配置，原生模型参数和 Python CLI 不能传入根目录映射。

### 新增 Obsidian 接入与引用覆盖

- 接入模式把资料写到外部库的 `Literature/`，`state/`（含审批密钥）留在库外；库内其他笔记字节不变。
- 不创建、不改写 `<vault>/.stignore`；已有忽略规则保持原样；独立模式仍生成模板。
- 库目录不存在时 `init` 返回 `vault_not_found` 且不创建目录；相对路径、符号链接库路径、库内含工作台根、库位于 `state/` 内均拒绝。
- 同步冲突只扫描 `Literature/` 子树：库内无关冲突不阻塞文献写入，文献子树冲突仍停止写入。
- 归档笔记保留稳定文件名，带 `citekey` 与 `aliases`；引用键由作者/年份/标题机械生成，非拉丁或缺失时退化为 ID 前缀，重复键加稳定后缀。
- `read` 返回的 `citation` 与归档笔记中嵌入的 bibtex/纯文本一致；导出只接受已归档论文，写新文件且幂等，不覆盖已有 `.bib`。
- 外部库在其他工作区只读可用；`workspace-write` 下必须工作台根与库都在工作区内，插件在宿主策略层同时校验两者；`danger-full-access` 仍是人类显式选择。
- 真实 CLI 子进程验证 `--vault` 由宿主配置传入，模型参数无法设置库路径。

### 端到端验证要点（可复现）

`python3 tests/e2e_flow.py` 在 `/tmp` 建一次性工作台与模拟 Obsidian 库，走完整人工链路：

- 默认未配置 → `standalone` 初始化；`save-settings` 切到库 `attached`，`Literature/` 进库、`state/` 留库外、不写 `.stignore`、原有笔记字节不变；相对路径被拒。
- 候选幂等去重；摘要级阅读含证据主张；项目描述版本化且重存旧内容不回滚；关联独立并绑定项目版本；项目筛选命中。
- `read` 返回 `Fixture2025Fictional` 形式的引用键与 `[[双链]]`，BibTeX 含 DOI；归档预览已含引用节。
- **真实 `/dev/tty` 审批**：错误答复被拒且目标文件不存在；输入完整计划号后归档成功，笔记含 `aliases`、BibTeX 与阅读稿来源链接。
- 导出仅含已归档论文、重复导出幂等、未归档 ID 报 `not_archived`；计数为 1 候选 / 1 归档 / 1 项目。
- 只读查询（status/list/list-projects/read）后库内文件 mtime 与大小完全不变；临时目录按精确路径清理。

### 新增「代码与数据分离」覆盖

- 默认数据根为 `$DSH_LITERATURE_ROOT`，否则 `$XDG_DATA_HOME/literature-workbench`；CLI 与插件解析一致，且断言默认根不落在代码检出目录内（回归测试）。
- `.gitignore` 忽略 `state/`、`vault/`、`settings.json`、`.validation/`；提交前检查列表确认无审批密钥、无运行数据。
- 随包 Skill 移入仓库内 `.agents/skills/literature-workbench/`，预设按新相对路径加载；真实宿主测试仍能在无关 cwd 发现该 Skill，且不导出手兄弟技能。
- 数据根可整体迁移/备份：迁移后 `status` 显示新 root、仍为 `standalone`、0 篇记录；仓库内不再保留 `vault/`。

### 新增「插件内初始化与配置」覆盖

- 无参数 `literature_setup` 只做幂等初始化，不弹批准；`vault` 变化才请求真实人工批准，拒绝/取消/返回非 `allowed-once`/无审批通道时零写入、零初始化。
- 批准提示含工作台根、库路径、`settings.json` 路径、影响与「不授予文件权限」说明；缺少 `.obsidian` 时提示但不代建。
- 路径校验在批准前完成：相对路径、空串、不存在、符号链接、`/`、主目录、root 在库内、库在 state 内均拒绝；只读会话或根越界直接 `FS_SANDBOX_DENIED`，不打扰人工。
- 配置存于 `<root>/settings.json`（0600、`{"version":1,"vault":...}`、本机不同步），只能经策略校验的 CLI 写入；损坏、未知版本、多余字段、符号链接设置文件均 `SETTINGS_INVALID`/`unsafe_path` 失败关闭。
- 插件每次调用重新读取设置，改库后无需重启；宿主 overlay 的 `vault` 优先。等待批准期间配置被改动返回 `SETTINGS_CHANGED`，不覆盖。
- `settings` 只读动作可在只读会话查询，`save-settings`/`init` 在只读会话被拒；真实 CLI 验证 `--root` 单独使用即可命中 `settings.json`。

### 保留的核心与宿主安全覆盖

- DOI/arXiv 规范化、同名不盲目合并、冲突标识拒绝；固定根、FIFO、文件与生成记录上限。
- 摘要原文、PDF页和编号结构定位；元数据范围限制，不把存在性检查冒充科学验证。
- 计划签名、有效期、源哈希、重放和覆盖拒绝；静态批准快照，活动Markdown/HTML/Obsidian内容中和。
- PDF流式限量、超时、500页截断拒绝；中断只补本机回执，不重复写正式文件。
- 真实伪终端先拒绝，再输入完整计划编号批准；本机审计失败有明确警告。
- 通用工具隐藏与执行守卫、未知嵌套参数拒绝、固定子进程argv、取消清理子进程。
- 人工批准等待、拒绝、取消、不可用、策略禁用，以及等待后的内容和权限变化检查。
- 宿主权限缺失时写入停止、安全只读保留；只读不创建锁/临时文件/审计/回执。

宿主测试使用已安装的真实 `ToolRuntime`、`ApprovalService`、`SkillRegistry`、`FileSystemSkillProvider`、`SandboxPolicyService` 和 schema 校验器。人工答案、会话输入和界面投影采用受控 fixture，不冒充真实浏览器人工操作。

## 复现

在工作台目录运行核心测试：

```bash
python3 -m unittest discover -s tests -v
```

在插件目录运行完整测试，包路径指向本机已安装 DSH：

```bash
DSH_PNPM_ROOT=/home/bunnylutts/.local/share/pnpm/global/v11/18555-18e03b1a95385fd7-0/node_modules/.pnpm \
  node --test test/*.test.js
```

未指定该变量时，真实宿主测试会明确跳过，不能把跳过当成完整验收通过。

在项目根目录仅组合配置，不启动服务器：

```bash
DSH_HOME="$PWD/literature-workbench/dsh-plugin/.validation/home" \
  dsh --profile web \
  --patch "$PWD/literature-workbench/dsh-plugin/cordis.patch.yml" \
  --dump-config
```

## 尚需人类配置或真实环境验证

> 本清单来自 0.2.x 阶段，部分条目已由上方 0.3.x 各节完成（插件已安装并 `active`、当前库已接入用户 Obsidian vault、工具为 13 个）。保留原记录，最新状态以上方各节为准。

1. 按[插件启用说明](dsh-plugin/README.md)把 overlay 加入原服务配置，保留原启动参数，并由用户选择时机重启原服务。不要另起第二服务器。新会话选择“文献研究”；旧会话不会自动变更。
2. 决定库位置：会话里说「初始化」由 `literature_setup` 建库；要接入现有 Obsidian 库就提供其绝对路径（目录需已存在），宿主会弹人工批准并写入 `settings.json`。也可改宿主 overlay 的 `vault`（优先级更高）。接入后旧库记录不会自动搬移；当前实际库为空，切换无数据损失。接入前建议先备份 Obsidian 库。
3. 确定共享库位置、文献写入会话，以及是否登记项目目录。无需把项目搬入库，也不要把本机映射同步到 Vault。
4. 在真实 GUI 核对12工具名单、人工批准界面与宿主权限；外部工作区默认只读符合当前宿主限制，不代表写入失败时可以自动提权。
5. 选择可同步的项目最小描述，审核上下文文件及摘要中的敏感信息。路径过滤不保证正文没有秘密。
6. 决定保留独立 Vault 还是备份迁移真实资料；Syncthing只同步资料，仍只有一台自动化写入主机。
7. 真实数据库/API 检索与合法 OA 全文获取已在隔离库端到端验收（见顶部 2026-10-23 真实文献验收）；付费/机构来源（CNKI、出版社 API）、移动端同步、真实浏览器"归档"点击仍未验收。
8. 完整 `nature-paper-card` 官方准备/审计脚本不能在受限模式执行，轻量草稿不能冒称完整审计精读。

这些边界不影响本地实现完成，但真实启用前仍须核对。限制只约束该受限预设与专用操作，不是对其他会话、用户终端或操作系统的沙箱。
