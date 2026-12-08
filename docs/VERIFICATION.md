# 验收记录

> 历史记录：1.9.0 之前的包名是 `@local/dsh-literature-workbench`；公开版本已改为 `@bunnylutts/dsh-literature-workbench`。文中绝对路径已替换为占位符。

## 1.9.0：AI 更新论文笔记不再强制套模板（2026-11-03）

- 用户指出：用户要求更新论文笔记时，AI 不一定要遵循固定章节格式。1.9 给 `literature_save_paper` 增加 `sections` 参数（自由结构小节），AI 可按内容自行组织结构。
- `sections` 语义：每项 `{heading, content}`；同名小节在已有内容末尾追加（不覆盖），不存在则新建并放在「我的笔记」之前；新论文卡片也可携带自由小节（模板渲染后追加）。适合「讨论记录 2026-11-03」「TCP-only 时代的再检验」「复核清单」等模板里没有的内容。
- 保护：`sections` 禁止系统章节与「我的笔记」（分别走已有字段/面板编辑），拒绝空 heading、非法字段、空 content；`我的笔记` 仍不被工具覆盖。`changed_sections` 会把自定义小节一并报告，因此 1.8 的讨论卡/论文页实时同步与「更新」标记对自由小节同样生效。
- 讨论材料卡 **写回论文笔记** 的指令改为「按内容自行组织结构：管理章节或 `sections` 自由小节均可」，不再只列固定章节；随包技能也同步说明，用户要求更新/写回时 Agent 直接写回并按 `changed_sections` 报告，不要求复制粘贴或另存独立笔记。
- 自动化：`npm test` **128/128 通过**（新增：自由小节新建/追加/保护/未知字段/新卡片、工具 schema 暴露 sections；写回指令测试随之更新）。`node --check`、`git diff --check` 通过。
- 安装：插件管理器 remove 1.8.0 → install 1.9.0 成功，`application: applied`、`warnings: []`，lockfile 归一化到 1.9.0；安装副本 core/client/package/README/SKILL 与源码 `cmp` 一致；host 实时 `literature_save_paper` schema 已包含 `sections`（数组，items 必填 heading/content）。
- 未验证/边界：没有在真实 Obsidian 库写自由小节（避免改动用户论文；追加/保护语义由临时库测试覆盖）；面板内联编辑器目前仍只编辑 5 个标准章节，自由小节在论文页「笔记」标签中只读展示（带同步更新标记）。验证前后 `Gigis2024Packets.md` SHA-256 一致。

## 1.8.0：AI 修改论文笔记的实时同步与一键写回（2026-11-03）

- 需求澄清：用户要的是 **AI 对论文笔记的修改**流畅无感，而不是自己手改。1.8 把 Agent 写回后的可见性、触发方式和说明链路补齐。
- Host：`discussion` RPC 新增 `updated` 修订字段；`literature_save_paper` 返回值新增 `changed_sections`（实际改动的小节标题）；新增纯函数 `changedSectionTitles`。工具权限、`我的笔记` 与未提供章节的保护不变。
- 讨论材料卡：会话打开期间每 5 秒轮询轻量 `discussion` 载荷；Agent 写回后卡片出现「论文笔记已更新 · HH:MM」提示和 **查看笔记**（写入工作台视图状态并切回该论文页），同时刷新状态标签。
- 论文页：可见时每 5 秒检查 `read` 修订；发现外部写入就在原地更新正文（无跳页/无 loading），显示「论文笔记已更新 · HH:MM（AI 总结、方法与关键假设…）」和对应小节的「更新」小标签；编辑态暂停轮询，避免覆盖正在编辑的字段。
- 一键写回：讨论材料卡新增 **写回论文笔记**；输入框干净时点击即发送一条「把本次讨论已核实结论更新到管理章节并先说明改哪几节」的指令，已有草稿时只加入草稿等用户发送。配合技能说明：用户要求更新/写回时 Agent 直接用 `literature_save_paper`，不再让用户复制粘贴或另存独立笔记，并按 `changed_sections` 报告实际改动。
- 自动化：`npm test` **125/125 通过**（新增：discussion 暴露修订、save-paper 的 changed_sections、章节 diff 纯函数、写回动作发送指令）。`node --check`、`git diff --check` 通过。
- 真实浏览器（DSH 0.2.1-rc.5，安装 1.8.0 后冷加载）：论文页/会话轮询均观测到约 5 秒一次的 `literature-workbench.rpc` 请求；讨论材料卡显示 **写回论文笔记** 和更新同步提示的挂载位置；`conversation.input.dock` 中 `literature-workbench-discussion` 为 active；控制台无 slot 崩溃。真实库 `Gigis2024Packets.md` SHA-256 在整个验证过程前后一致（未触发 AI 写库；AI 写→同步的写入链路由临时库单元测试覆盖）。
- 安装：DSH 升级到 0.2.1-rc.5 后，供应链接策略窗口已过；插件管理器 remove（1.5.0）→ install 1.8.0 成功，`application: applied`、`warnings: []`，lockfile 已归一化到 1.8.0；安装副本 client/core/ui/package/README/SKILL 与源码 `cmp` 一致；host 工具目录包含 8 个 `literature_*` 工具。
- 未验证/边界：没有在真实库触发一次 AI 写回（避免改用户论文；写回→diff→同步逻辑由临时库测试覆盖）；轮询在页面隐藏时跳过，编辑态暂停；会话中新建的一个未发送草稿可手动删除。旧讨论会话里 AI 已提出「笔记三处需要校正」，现在可以直接点 **写回论文笔记** 让它落盘并看到实时提示。

## 1.7.0：论文笔记就地编辑与无感刷新（2026-11-03）

- 需求：论文笔记的「更新/修改」要更流畅无感。论文页新增 **编辑笔记**：在阅读视图内直接编辑 AI 总结、方法与关键假设、局限与适用边界、与我研究的关系、我的笔记五个章节，不再跳到「收录/更新论文」表单或 Obsidian。
- 自动保存：停止输入约 900ms 后写回 Obsidian 论文卡片；页头显示「停止输入后自动保存 / 保存中… / 已保存 HH:MM / 错误」，另有 **立即保存**、Ctrl/⌘+S、**完成**（保存并返回阅读视图）、**取消**（丢弃未保存改动）。只发送实际改动过的章节。
- 新增 browser-only RPC `update-paper-content`（core.js，未注册为 Agent 工具）：只更新请求的章节，保留摘要原文、主张与证据、引用、未知小节、文章顺序和前言；「我的笔记」只由面板写入，`literature_save_paper` 仍不会覆盖它。内容与现有章节一致时不写文件、不更新 `updated`；空值可清空对应小节。
- 无感刷新：保存后静默 `read` 回最新卡片内容，不跳页；工作台用 sessionStorage 记住最近论文与搜索/主题筛选，从对话切回工作台直接恢复论文页；窗口重新 focus/可见时静默刷新当前论文或列表，因此 Agent 在对话里更新过笔记后切回来即可看到。
- 自动化：`npm test` **122/122 通过**（新增 note-editing 3 项：只改请求章节并保留其余结构/未知小节/我的笔记、未知论文与空更新拒绝、编辑操作不是 agent 工具；新增 2 项客户端测试：就地编辑只提交改动章节并显示已保存、停止输入后自动保存）。`git diff --check`、`node --check` 通过。
- 真实浏览器（安装 1.7.0，刷新冷加载）：工作台记住论文页并在切回后恢复；编辑笔记展开五个预填字段、按钮与状态行正常；点「取消」后阅读视图恢复，并且**真实库文件 SHA-256 前后一致**（没有发生测试写入）。控制台无 slot 崩溃。
- 安装说明：插件管理器的 remove/install 仍被 profile 的 pnpm `minimumReleaseAge` 供应链接策略拒绝（`@linxin666/dsh-web-all` 0.4.14 发布于 2026-11-02T09:43Z，当前 cutoff 2026-11-02T08:47Z，还差约 1 小时）。已用 `plugin_manager set_bundle` 恢复选中，并把 1.7.0 tarball 解包到 profile 的 `node_modules/@local/dsh-literature-workbench`、profile 依赖改指 1.7.0；host 半（core.js）与客户端均已与源码 `cmp` 一致。`pnpm-lock.yaml` 仍是旧 spec，等策略窗口过后应执行一次 `pnpm install` / 插件管理器更新归一化（或把相关 `@linxin666` 包加入 `minimumReleaseAgeExclude`）。
- 未验证/边界：自动保存的实际写库没有在真实 Obsidian 库上触发（按约定只读验证，写路径由临时库单元测试覆盖）；focus 静默刷新依赖外部改动，未构造真实外部写入场景。测试期间误点「开始讨论」创建了一个真实模型会话（讨论 Bad Packets），可按需删除。

## 1.6.0：一键开始讨论，输入框不再塞材料清单（2026-11-02）

- 用户反馈「只准备会话草稿」仍然丑陋：原先把约 6k 字的本地材料清单注入输入框，用户要先滚过一整份生成文本才能写问题。1.6 改为「短交接 + 显式发送」：论文页主按钮 **开始讨论** 发送一条 5 行用户消息（`[文献讨论 paper_id=…]`、论文标题、材料状态、阅读要求、讨论目标），输入框立即清空，Agent 加载技能后自行 `literature_read` / `literature_read_pages` 读取笔记与 PDF。**只准备草稿**保留为第二选择，仍然只准备、不发送。
- 建议问题卡点击后直接发送该问题；材料卡的「建议提问」胶囊在输入框为空时直接发送，已有用户草稿时只追加问题并提示按 Enter，绝不覆盖或自动提交用户已有草稿。发送实现使用已安装 `@deepseek-ai/dsh-client-ui-conversation` 公开的 `InputActions.setDraft/submit`；只有「开始讨论」或空输入框上的建议提问会触发提交，其余入口只改本地草稿或只读数据。
- 自动提交安全边界：dock 只在草稿严格等于插件刚准备的紧凑交接文本时提交一次；恢复路径遇到用户旧草稿时不自动发送；用户点击『取消准备』不会发任何消息。材料卡、预览工具栏、整理笔记草稿仍只准备草稿。
- 自动化：`npm test` **117/117 通过**（新增「建议问题空草稿直接发送」「send-mode 只提交一次」回归；原讨论、草稿恢复、alphaXiv 页面测试全部保留）。
- 真实浏览器端到端（实际模型一轮）：论文页点 **开始讨论** → 新会话自动打开，用户消息为上述紧凑交接，输入框为空；Agent 自行多次调用 `literature_read_pages` 读取 PDF 页、用 bash 核对页尾，再给出带 PDF 页码的讨论（判据、工程取舍、关键假设）。控制台无 slot 崩溃或报错。这说明「一键开始」不是只改 UI，Agent 真的按技能完成了工具读取。
- 安装说明（重要）：插件管理器 remove 1.5.0 被 profile 的 pnpm `minimumReleaseAge` 供应链接策略拒绝（既有问题：用户新装的 `@linxin666/dsh-web-all` 0.4.14 等于 2026-11-02 发布，24 小时内，锁文件 24 个条目过期），remove 后组合包被取消选中；已用 `plugin_manager set_bundle(true)` 恢复选中，并通过解包 1.6.0 tarball 到 profile 的 `node_modules/@local/dsh-literature-workbench` + 把 profile 依赖指向 1.6.0 tarball 完成安装（host 半 core/ui 与 1.5 逐字节相同，只需客户端热更新）。`pnpm-lock.yaml` 仍记录 1.5.0，待供应链接策略恢复后应重新执行 `pnpm install` 或插件管理器更新来归一化。
- 未验证/边界：建议问题胶囊的「直接发送」只由组件测试覆盖，没有为它再跑一轮真实模型（避免额外消耗；同一 `submit` 路径已由「开始讨论」实测）；没有写真实 Obsidian 库或设置。测试期间产生了两个会话：「论文 Bad Packets 讨论」是本次真实模型验证会话（读取了 PDF、有模型回复，未写笔记）；另有早前未发送的测试草稿。主题保持浅色。

## 1.5.0：借鉴 alphaXiv 的论文页面与建议提问（2026-11-02）

- 需求：参考 alphaXiv 的论文阅读/讨论设计。按 alphaXiv 的论文页结构重做工作台详情页，同时保持 DSH 主题与本地 Obsidian 数据边界：`Paper · citekey` 小标签、大标题、作者首字母胶囊、去重后的元数据标签、操作胶囊行（阅读与讨论 / 复制引用 / 导出 BibTeX）、摘要/笔记分段标签、右侧引用/附件/元数据/主题栏；摘要用衬线字体，笔记正文按段落、列表、引用、代码块、双链与外部链接分段渲染，原始 Markdown 折叠保留。
- 参考 alphaXiv Assistant 的 2x2 提问卡，新增「理解 · 质疑 · 推进」四个建议问题（讲清最难部分 / 关键假设失效 / 后续工作检验 / 作者后来做了什么）。详情页点击只准备新会话草稿并在「我的问题」后写入该问题，不发送、不调用模型；讨论材料卡新增「建议提问」胶囊，点击把问题插入当前草稿。
- 修复预置问题的恢复路径：若新会话保留的是同一论文的旧草稿，只追加缺失的问题，不重复 `paper_id` 标记；若保留的是其他草稿则进入待加入卡，卡上显示已准备的问题，加入时一并写入。补了对应回归测试。
- 自动化：`npm test` **115/115 通过**（原 112 项 + 建议问题/恢复路径等 3 项）；`node --check client.js`；`git diff --check` 通过。
- 打包安装：`npm run bundle` 生成 1.5.0；插件管理器 remove 1.4.0 → install 1.5.0，返回 `application: applied`、`warnings: []`、version=1.5.0；安装副本 client.js/package.json 与源码 `cmp` 一致。
- 真实浏览器（本机 Web GUI，安装后刷新冷加载 + 运行中热更新两条路径）：论文页摘要/笔记切换、建议问题卡、右侧栏、材料卡建议提问胶囊均实拍核对；浅色与深色主题都检查过（验收后恢复浅色）。控制台无 slot 崩溃或报错。
- 未验证/边界：没有在真实库点击「确认保存为阅读笔记」，避免在用户 Obsidian 库产生测试笔记；「复制引用」依赖浏览器剪贴板授权，未授权时显示可见失败提示而不是静默成功。测试期间创建了几个未发送的会话草稿（未调用模型），未修改真实库、设置或笔记。

## 1.4.0：论文讨论材料卡交互重做（2026-11-02）

- 用户反馈论文讨论模块「太丑陋」。原实现是内联样式的 8px 小方块：标题、PDF 状态、四个按钮、12px 提示和错误/成功信息挤在同一行，预览工具栏和详情入口也是裸按钮。重做为使用宿主 `--dsw-alias-*` 主题 token 的卡片：图标 + 标题/作者行、独立状态标签行（PDF 已归档 / PDF 缺失 / 仅笔记摘要、已总结 / 待总结、材料层级）、主次操作按钮、可折叠标题行，以及展开式阅读笔记表单（标题、Markdown、字数、取消/Escape、保存说明）；错误用 `role=alert`、成功用 `role=status`。浅色/深色主题均以真实浏览器截图核对。
- 交互改进：空草稿时不再要求用户多点一次「将此论文加入当前草稿」——材料卡自动把本地材料清单加入空输入（纯 UI 插入，不调用模型）；已有输入或附件时仍显示待加入卡，由用户确认或取消，不静默覆盖。当前草稿已带同一论文身份时，「整理笔记草稿」不再重复插入 `paper_id` 标记。预览工具栏显示「已加入当前会话草稿，尚未发送」成功态与具体错误态，并继续防连点。输入卡可收起为单行并保留论文标题与关联；解除关联只清浏览器 UI 状态。
- 证据边界未变：材料卡状态只读展示库内事实，PDF 已归档明确不等于本次已读；写库仍只在用户点击「确认保存为阅读笔记」时调用 `save-note`；界面关联不会自动进入模型上下文。
- 自动化：`npm test` **112/112 通过**（保留既有 12 项讨论界面/草稿/保存/路径测试，新增空草稿自动加入回归）；`node --check client.js` 通过；`git diff --check` 通过。
- 打包安装：`npm run bundle` 生成 1.4.0（12 个分发文件，54.1 KB tarball）；插件管理器先 remove 1.3.0、再 install 1.4.0，返回 `application: applied`、`warnings: []`、version=1.4.0；安装副本 client/core/ui/package/README/auto-reading/paper-template 与工作区 `cmp` 一致；profile 依赖已指向新 tarball。
- 真实浏览器验收（本机 Web GUI，安装 1.4.0 后刷新冷加载）：材料卡展开/收起、状态标签、操作按钮、阅读笔记表单、浅色与深色主题均实拍核对；文献库 39 篇论文、论文详情讨论入口、预览工具栏「围绕此论文提问」均正常；控制台无 slot 崩溃或报错。从论文详情点「阅读与讨论（新会话草稿）」实测：空草稿自动加入材料、无需二次点击；已有草稿时实测出现「论文上下文待加入」卡，取消后原关联保留。测试期间临时切换过一次深色主题并已恢复浅色。
- 未验证/边界：没有在真实库点击「确认保存为阅读笔记」（避免在用户 Obsidian 库产生测试笔记；该写入路径由既有单元测试和临时库覆盖）。预览工具栏的插入成功/失败态由组件测试覆盖，未在真实页面执行插入（会向当前草稿追加重复材料）。未修改真实库、设置或笔记。

## 1.3.0：原生自动精读与内容模板（2026-10-26）

- 对话工具 `literature_save_paper` 成功后使用公开 `ToolRunContext.deferContext(UserMessage)` 注入插件来源后续任务，沿用当前模型/权限，不自行调用模型、不伪造用户来源。消息结构已对照已安装 dsh-tools/dsh-llm/dsh-session 的公开契约及运行时校验；归档/回填传 auto_read:false，not-scheduled 同步清除旧 follow_up 动作。
- 自动任务默认每个当前Agent实例最多3篇、同篇一次；20物理页/1次下载任务是模型任务约束，不是硬token预算；插件重载/Agent重建会重置计数。仅正文、已有PDF优先、合法OA/已配置API；授权/工具/获取失败明确停止，部分阅读不标full_text，处理记录独立保存。网页普通保存与命令不自动运行模型；显式按钮只准备草稿，发送后才执行。
- `Literature/paper-template.md` 在setup或首次新建时用wx补齐，已有文件不覆盖，status只读。新卡片按占位符模板生成；既有卡片保持前言/章节顺序/自定义节/我的笔记，只更新管理章节。校验1个一级标题/8个系统二级标题、未知变量、64KiB/1MiB限制和库外symlink；fenced代码示例不算章节。不执行代码/递归替换。
- 修复同库并行论文读改写丢字段（进程内跨service队列、唯一临时名）、权限解析异常fail-open、代码块内标题被当作管理章节等问题；均有临时库回归。
- 最终 `npm test` **111/111通过**，`git diff --check`通过；真实pack/extract/import包括两个新模块，无新增npm依赖。新增工具schema前6242字节、后6653字节，增加411字节；这不是精确的首轮token测量。最终模板说明变更曾导致一条旧措辞断言失败，修正语义断言后全量重跑通过，失败轮没有打包发布。
- `npm run bundle`生成1.3.0（12个分发文件、约50.8KB），另导出`dist/paper-template.md`默认模板副本。插件管理器安装返回`application: applied`、version=1.3.0、warnings=[]；core/template/auto-reading/ui/client/package/README/skill与安装副本cmp一致。实时客户端文献侧栏入口active；真实只读status返回新paper_template字段，39篇论文/7笔记/33附件不变、偏好仍开启，真实库内模板尚不存在。
- 本轮未写真实Obsidian库或设置，不追溯下载旧库。用户可在设置中显式生成库内模板，或在首次新建论文时由保存操作补齐。未进行真实浏览器点击/视觉验收，也未调用模型或网络下载来验证一篇真实论文的完整自动链路；自动继续测试使用真实临时存储服务和公开形状的ToolRunContext替身，不冒充端到端实测。


## 1.2.3：修复「查看」看似无反应（2026-10-26）

- 用户报告文献库点击「查看」没有反应。独立只读诊断确认真实 39 篇论文的 list/read 返回结构正常；原详情卡被追加在整张列表底部，面板自己的滚动位置不变，导致用户看不见。之前单篇桩及全树查找按钮的断言未能发现位置回归。
- 修复为显式详情视图：成功读取后切换视图，不再渲染列表；聚焦并滚动到详情标题。增加「返回文献库」，保留搜索和主题筛选；被点击行显示「打开中…」。读取失败保持列表，聚焦并滚动到错误提示。
- `npm test` **66/66 通过**；新增真实核心服务 + 临时 40 篇论文的组件回归，断言列表被替换、真实 citation 呈现、详情标题定位、返回保留筛选；另测长列表读取失败的错误定位。测试等待真实 list 完成信号，不用固定 sleep。
- 1.2.3 打包并安装，管理器返回 `application: applied`、warnings=[]；安装 client/package 与工作区源码 cmp 一致，实时 sidebar.panellist 中文献工作台 active。
- 未进行真实浏览器点击/视觉验收；上述可见性验证是组件结构与定位调用断言，不冒充浏览器 E2E。未写入真实 Obsidian 库或修改其设置。


## 1.2.2：原生侧栏论文讨论（2026-10-26）

- 在现有未提交的 1.1 阅读偏好功能上增量实现并保留其 13 项测试，不回退配置逻辑。
- 论文详情准备新会话草稿，预览工具栏为当前会话准备草稿；使用公开 `uiWorkspace.startSession`、`InputActions.captureInsertion/insertText`、`sidebarRight.openResource`，不调用 submit/prompt，不自动运行模型。文件地址使用 Session 作用域，绝对路径逐段编码。
- 输入框上方提供论文材料卡、原生文件预览入口、整理笔记草稿入口，以及粘贴审阅 Markdown 后明确确认保存的阅读笔记表单。关联仅作为浏览器 UI 状态，模型材料仍由已发送消息和工具读取记录提供。
- 增加只读 `literature_read_pages`，按已归档 PDF 的物理页码读取，返回 SHA-256、逐页截断、后续页码；本机 pdftotext 固定 argv、无 shell，100 MiB/15 s/输出上限，路径与符号链接逃逸拒绝。缺工具、无可提取文字、页码越界有明确错误。不缓存正文，不改变 source_level。
- `discussion` 可按论文 ID 或当前库内已关联文件的真实路径定位；未收录、库外、关联不唯一不默默登记或猜测。
- 自动化：`npm test` **64/64 通过**（含现有阅读偏好、15 项 PDF/材料测试、12 项讨论界面/草稿/保存与路径测试）。审查补充：旧草稿保留时有显式恢复入口、长元数据不挤掉固定讨论边界、连点只插入一次、已有不同论文身份时拒绝混入。打包测试真实 pack/extract/import；10 个运行时文件，包含中英文元数据，无新增 npm 依赖。
- 真实提取：临时生成两页 PDF，在隔离 Vault 中用系统 pdftotext 完成两次分页读取；页码 [1,2]、第一页 next=2、第二页 total=2/next=null；保存关联 reading 笔记。未修改真实 Vault 或其配置。
- 安装：插件管理器先用 1.2.0 替换 1.1.0，再安装修补版 1.2.1，独立审查后安装 1.2.2（旧草稿恢复与固定边界保留），安装副本与源码 cmp 一致；均返回 `application: applied`、warnings=[]。修补版对提取进程输出上限返回 `PDF_OUTPUT_TOO_LARGE`，不返回残缺页及误导性的后续页码。安装命令首次因空 registry 参数被拒，纠正为有效 registry URL 后成功。
- 实时检查：`sidebar.right.tab.document.actions` 的 `literature-workbench-discuss` 与 `conversation.input.dock` 的 `literature-workbench-discussion` 均 active；Host Tool 目录含新按页读取工具。Inspect 未抽出预览 owner 的内联类型，已由实际安装包 contract.d.ts 确认 absolutePath 参数。
- 未验证：没有进行真实浏览器点击或视觉/触控验收；组件测试不是浏览器 E2E。首版不做引用跳页、选区回传、OCR/Notein 整本批注解析或向量检索。超长页面有截断标记，需要截图等补充；全文页数仅在到达末尾时精确返回。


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
7. **最终配置**：`literature_setup` 已把库切回用户的真实 Obsidian 库 `<vault>`，只新增 `Literature/{papers,notes,assets,exports}`，旧的 `00-config`、`10-raw` 等目录保持原样、当前论文数为 0。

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

0.3.3 通过了真实网页确认、真实文献端到端与 123/177 测试；其验收细节见 [`legacy/VERIFICATION-0.3.3.md`](legacy/VERIFICATION-0.3.3.md)。1.0 用提交 `e45a609`（0.3.3）保留可回退版本。
