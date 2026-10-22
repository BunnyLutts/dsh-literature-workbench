# DSH 一体化文献工作台插件

## 0.3.3 推荐入口

一个可安装 bundle 包含：侧栏“文献工作台”页面、会话内同名视图、13 个原生业务工具、`/literature` 命令、可选“文献研究”受限预设、唯一工作台 Skill、Python 核心及说明。界面与工具调用相同 Host 操作服务；全局入口不限制普通会话的其他工具，只有选用专用预设时才施加原来的工具白名单。

**使用顺序：** 选择操作会话 → 核对/显式选择库位置和文件权限 → 初始化预览并再次确认 → 收录文献 / 保存研究项目 → 详情中关联项目与阅读稿 → 预览归档并再次确认 → 按项目导出 BibTeX。已有 Obsidian 库在“设置与帮助”接入；选址不初始化、不迁移/合并资料，不改个人笔记或同步规则。网页使用独立的可信浏览器确认，不调用模型 ApprovalService；实际文件策略允许时，`danger-full-access` + 模型审批 `never` 也能用户确认，策略不变。原生工具审批仍可能因 `never`、无活动回合或通道不可用而拒绝。

界面会显示权限与审批失败原因、空库引导、搜索筛选与截断提示；受控文本使用返回的 Unicode `next_offset` 分页，预览和来源只按纯文本渲染。项目描述与候选仍分别版本化/去重，保存阅读稿或简报不隐式建立项目关联。

### 安装与分发

源码目录执行 `npm run bundle`，将输出的完整 `.tgz` 路径交给 DSH 插件管理器安装。也可用 `npm run build` 输出的全新 staging 目录作本地安装；无需把源码目录的相邻文件留在目标机器。源码直接 `npm pack` 会明确拒绝，以免误发缺少 Python/Skill 的残缺包。staging 不含测试、`.validation`、文献数据、settings 或私人技能；不执行第三方安装脚本。

安装后以管理器的 `application`、告警与实时 Client 注册为准。刷新现有 DSH 页面不保证清除已链接模块的 Host 缓存；若需重启现有 Host，必须另获人类明确许可，不能自动另开服务器替代现有 GUI。以下 overlay 命令仅供高级源码调试，不授权修改当前服务状态。

环境要求：Node ≥22、Python 3、POSIX 文件锁；`pdftotext` 可选。不自动安装系统依赖，不承诺外部研究技能或全文来源已接通。

本地 JavaScript ESM 插件，无第三方运行依赖。通过实际 DSH 的 `agentPresets`、`tools`、`commands`、`approval` 服务接入。

## 组件

- [预设注册器](preset.js)：通过 `ctx.agentPresets.register()` 注册 `literature-research`（文献研究）。子插件文件 URL 从模块位置计算，不硬编码机器路径。
- [原生工具](index.js)：通过 `ctx.tools.register()` 注册业务工具；使用固定 Python CLI 和 JSON stdin，无 shell 拼接。
- [参数 schema](schemas.js)：标准 JSON Schema，拒绝未知字段与嵌套未知字段。
- [本地补丁](cordis.patch.yml)：顶层注册器由 DSH 按补丁位置解析。

## 工具与权限边界

13 个专用原生工具：

```text
literature_status
literature_list
literature_list_projects
literature_save_project
literature_link_project
literature_read
literature_save_candidate
literature_save_reading
literature_save_digest
literature_setup
literature_export_bibtex
literature_prepare_archive
literature_archive
```

预设另外只挂载 persona、技能文件系统 provider、`skill` loader、`web_search`/`web_fetch`、`ask_user_question` 和 `todo_write`。不挂载通用文件工具、shell、委派、workflow、插件管理或任务板执行工具。`literature_read` 只允许文献库和下述文档命名空间，不是通用文件读取器。

### 共享库与项目

全部 13 个工具共同接受可选 `library_root`：用户明确提供安全绝对数据根，省略保持共享默认。每次按所选根读取其 `settings.json`；宿主显式固定 `root` 时，不同选择返回 `LIBRARY_CONFIG_LOCKED`，固定 `vault` 也不可绕过。选择器仅决定本次位置，不改全局/会话默认、不授权、不迁移/合并资料、不按项目/cwd 自动建库。GUI 选址仅影响该页面，模型操作同一非默认库时每次仍须传 `library_root`。

root 保存本机 `state/`，文档默认在 `<root>/vault/Literature/`，也可接入既有 Obsidian vault 的 `Literature/`。可以在工作区 B 中查询已存项目 A，无需每个项目复制库或重装 Skill；先明确 `project_id`，不要把 B 的上下文误当 A。

- `literature_save_project` 保存最小描述：必填 `project_id`、`name`、`research_question`，可选 `description`、`keywords`、`exclusions`。ID 为小写字母开头、后续小写字母/数字/下划线/连字符、最长 64 字符。同内容幂等；修改生成不可变新修订，不覆盖旧稿。不接受源目录、文件清单或权限字段。
- `literature_list_projects` 查询已保存的项目，`literature_read` 的 `project_id` 选择器读取最新描述及有总量/截断标志的有界关联视图；不会打开该项目目录。
- `literature_save_candidate` 始终保存全局唯一论文。去重返回已有 `paper_id` 后，使用 `literature_link_project` 显式关联目标项目；必填非空 `relevance_reason`，最多 5000 字符，`relation` 可选 `related/background/baseline/method/dataset`。同一论文可关联多个项目；关联追加记录并钉住所用项目修订，不改写论文元数据。
- `literature_list` 可用 `project_id` 筛选显式关联的论文。阅读稿和简报的可选 `project_id` 只标记项目分析并钉住修订，**不会自动建立论文关联**。

保存项目描述意味着它会进入实际文档根下共享的 `Literature/`；先确认适合共享，不自动复制原始源码、私有文档或主机路径。

### 受控文档与项目文本读取

同一个 `literature_read` 的 `path` 支持：

- `Literature/...`：文献库相对路径，交给固定 CLI。
- `@workbench/README.md`、`@workbench/TOOLS.md`：只读插件代码父目录的两个固定说明文件，与数据 `root` 无关。
- `@skills/<name>/<resource>`：通过真实宿主 `ctx.skills.list/get({cwd, scope, signal})` 的获胜技能定位目录。技能名严格限制为 `literature-workbench`、`nature-academic-search`、`nature-literature-pipeline`、`nature-reader`、`nature-paper-card`、`nature-downloader`、`nature-ref-verifier`、`agent-reach`；允许 `.md/.yaml/.yml/.json/.txt/.py` 文本，脚本也不执行。服务、技能或资源缺失即明确失败，不扫描 HOME。
- `@project/context`：仅使用当前真实会话不可变的 `session.header.cwd`，读取固定项目清单，返回**最小描述、允许文件名和清单 SHA-256**。不调用可能记录目录恢复的 `workingDirectory.ensure`，不自动读取 README/源码、不扫描、不注册项目、不复制内容。原始会话根缺失即失败，不回退到进程 cwd。
- `@project/<allowed-file>`：随后显式读取该清单允许的单个文本文件。
- `@projects/<id>/context`、`@projects/<id>/<allowed-file>`：仅针对宿主配置 `projectRoots` 中明确映射的目录。中央项目描述本身不授予源目录读取权；映射、绝对根不会写入文献库或作为模型参数开放。目录清单的 `project_id` 若与映射 ID 不符即拒绝，不能在调用中更改 cwd 或猜其他项目路径。

项目目录可由人类维护固定清单 `.literature-project.json`，例如：

```json
{
  "project_id": "my-project",
  "name": "My project",
  "research_question": "Which retrieval methods fit this project?",
  "keywords": ["retrieval"],
  "exclusions": ["unrelated tasks"],
  "context_files": ["README.md", "docs/research-question.md", "src/retriever.py"]
}
```

清单最多 64 KiB，只接受上述项目描述字段及可选 `description`、`context_files`；名称最多 200 字符、研究问题 10000、描述 20000，关键词/排除项各最多 30 个。`context_files` 最多 16 个唯一普通相对文本路径；省略时仅允许 README.md，显式列表（含空列表）按原样限制。没有清单时描述为 null、只允许显式读 README.md，**不从目录名推断项目 ID**。读取 context 不证明这些文件存在，也不读取其内容；响应是分页 JSON 文本，完整上下文总上限 200 KiB。

项目文本允许 `.md/.txt/.json/.yaml/.yml/.toml/.cff`，常见源码后缀只有在清单明确列出时才可按文本阅读（见 [实现白名单](project-resources.js)）；永不执行。所有资源是 1 MiB 内无 NUL 的 UTF-8 普通文件，按普通相对 POSIX 路径校验；拒绝绝对路径、空/隐藏/越级段、反斜杠、百分号编码、凭据类文件名和根内任何符号链接。唯一隐藏路径例外是内部固定清单，不能通过普通路径直接读取它。可信宿主根可先规范化以兼容安装/配置别名，调用方资源仍不能借符号链接越界。显式文件读取后再次复核清单 hash，变更即停止并要求重读上下文。

`paper_id`、`project_id`、`path` 必须三选一；分页仅适用于 `path`。`offset` 默认 0，`max_chars` 默认 20000，范围 1–50000，按 Unicode 字符分页。响应只报告命名空间路径，不暴露源目录根。`@...` 命名空间仅在插件适配器存在；CLI 只读取库相对路径或已保存的项目/论文选择器。

```json
{"path":"@projects/my-project/context"}
```

```json
{"path":"@projects/my-project/docs/research-question.md","offset":0,"max_chars":20000}
```

这些读取不增加 shell、文件修改、网络凭据或完整精读脚本权限，也不会把项目映射当成库根写授权。

插件还调用宿主原生机制：

1. `ctx.tools.restrict({allow: []})` 屏蔽继承的全局工具，保留该预设自己注册的工具。
2. `ctx.tools.presentAs('native')` 明确使用原生 JSON 工具，不暴露 `run_code`。
3. `ctx.tools.guard()` 在执行边界拒绝白名单之外的工具，防止额外挂载的操作绕过。

这些限制只作用于选用该预设的会话。它们不是操作系统沙箱，也不会约束其他 standard 会话、用户终端或其他程序。库目录、插件代码与主机配置必须由可信人类维护。插件侧子进程边界由手工会话策略/规范路径检查与 Python 核心校验共同实现，不能假设通用文件沙箱自动包住插件代码；没有新增 OS `sandbox.confine`。

### 当前宿主文件策略

每次库业务调用都从真实 `ctx.sandboxPolicy.resolve({session})` 解析本会话策略；`status.data.access={mode,workspace_root,can_write,reason_code,reason}` 报告实际结果，工作区不会由 `library_root`、调用方 session_id 或模式字段替换。`workspace-write` 下，**工作台 `root` 与实际文档根 `vault`（省略时为 `<root>/vault`）必须同时位于会话工作区内**；任一路径越界或会话已知只读，写操作返回 `FS_SANDBOX_DENIED`。策略服务缺失、未知或不可可靠解析时，写操作返回 `FILE_POLICY_UNAVAILABLE`，均不启动子进程、不自动提权。两个根都按真实路径规范化后检查；尚不存在的路径使用已有父目录解析，不能借字符串前缀、符号链接或未初始化状态绕过。不采用额外临时目录可写例外。

当前已安装宿主 `0.2.1-rc.2` 没有额外持久可写根 API；`root`、`vault`、`projectRoots` 配置都不是 sandbox 授权。其他代码工作区若不同时包含状态根和 Obsidian 文档根，只能安全只读查询共享库。需要写入时，推荐由人类选择同时包含两者的工作区（例如共同父目录），再通过项目描述/映射查目标项目；仅包含 `root` 而不包含外置 vault 的旧写入工作区也不能保存。只有人类明确选择且宿主实际返回 `danger-full-access` 时插件才采用该策略，绝不自动切换或用配置绕过。

状态、项目列表、已有 UTF-8 文本与单篇 `read.citation` 在只读/未知策略下改走核心内部的无写入通道：只使用已有共享锁，不恢复回执、不生成审计或临时文件，也不自动初始化。外置 Obsidian vault 在其他不包含两个根的工作区中同样可安全只读查询。PDF 提取需要来源快照，安全只读时返回 `read_only`；可以改读已取得的授权 UTF-8 文本。工作台/技能文档命名空间始终是单独的纯读取。**`literature_export_bibtex` 会写文件，不在安全只读动作中，权限不足时拒绝导出。** 内部传输选项不属于模型参数，不应让模型自行拼私有 CLI 参数。

归档在首次计划检查前和人类等待后的每个内部调用前重新检查写策略。人工归档批准不是权限提升；等待期间会话降为只读就拒绝后续检查/提交。

## 在 Obsidian 中引用与导出参考文献

1. 用 `literature_read` 的 `paper_id` 读取已保存论文；返回 `data.citation`，包括 `citekey`、`obsidian_link`（形式为 `[[citekey]]`）、`plain` 和 `bibtex`。复制实际返回值，不自行猜引用键。
2. 新建正式归档笔记的 frontmatter 带 `citekey` 和 `aliases`，正文有“引用”节、纯文本及 BibTeX。归档仍须按下节完成原生审批或网页用户确认；完成后可由用户把返回的双链粘贴到同一 Obsidian vault 的其他笔记中，借别名引用。未归档候选只有引用信息，不证明目标笔记已存在；旧笔记不自动改写或补别名。键冲突检查只针对工作台自身正式文献，不扫描或改名 vault 其他笔记；其他位置的同名/别名冲突由用户检查。
3. 批量使用 `literature_export_bibtex`：可选 `paper_ids`（最多 100 个已归档 ID）或 `project_id`（只导出该项目关联的已归档论文），**不能同时提交两个筛选器**；两者都省略时导出全库已归档论文。显式指定未归档 ID 返回 `not_archived`，不会替用户归档。

例如，对 `literature_export_bibtex` 提交下列参数，替换为实际已保存项目 ID：

```json
{"project_id":"my-project"}
```

导出新建 `<vault>/Literature/99-exports/references-<内容哈希>.bib`，返回相对文档根的 `path`、`entry_count`、`paper_ids` 和 `duplicate`。同内容重复调用复用文件，内容改变产生新文件，不覆盖旧导出；文件被手工改动后也不会强行覆盖。只使用返回路径，不能向工具指定任意输出文件。用户可按需手工导入参考文献软件，插件不自动安装或配置 Obsidian 引用插件、Zotero 或其他引用系统。

**所有引用信息只由已保存元数据机械拼装，不联网、不补抓字段、不核验文献身份或 DOI，也不是经过审校的期刊格式。** 有 citekey、正式归档或成功导出不等于已取得全文/已读/已核验；投稿前仍须逐字段核对原始来源、条目类型和格式。

## 两类确认与审计

`literature_prepare_archive` 创建有效 15 分钟的核心归档计划。`literature_archive` 必填 `plan_id`，另可带公共 `library_root`；核心核验签名、哈希、有效期、精确预览和单次消费，不向模型暴露 CLI 授权参数或 `inspect-plan` 动作。

**原生工具：** 换库/归档调用真实 `ApprovalService.request()`，reason 绑定实际 root/vault 与精确意图，仅本次 `allowed-once` 可继续；无 agent/callId、无活动模型回合、`never`、拒绝、取消或不可用均可能失败，不保证弹出人工窗口。宿主 answerer 也可能来自机器，`allowed-once` 并非全局人类来源证明。原生服务保留 `approval/asked` / `approval/decided` 审计，不以 `approved:true`、历史授权或聊天“yes”替代；不要建议 `/permission ask` 或 Auto 来获得人类授权。

**网页用户：** 初始化/换库/归档经可信浏览器专用 `literature-workbench.prepare/confirm/cancel` RPC，先展示惰性纯文本预览，只有用户再次点确认才执行；不调用模型 ApprovalService、不需要正式模型回合，不伪造该服务或修改审批/文件策略。文件策略允许时，`danger-full-access` + 模型审批 `never` 可网页确认。内部回调仅绑定私有执行上下文，不属于 Tool 或普通 `/literature` 参数；确认 ID 不传给模型、不显示在结果、不持久化。

网页计划有效 2 分钟、一次性，绑定同一认证 browser peer、同一会话、实际 root/vault 与精确 reason/hash；setup 还绑定原有/目标配置及变化/初始化意图。确认前原子消费，取消、过期、配置/权限变化或失败都不自动重试。它与 15 分钟核心计划相互独立，不能互相替代；等待前后仍由同一业务内核复查文件边界，不扩大 workspace。

确认摘要和结果留在宿主 `storage` 的 `json` backend Kv 单元 `literature_workbench_user_confirmations`（表 `receipts`），不存 token，也不伪造原生 `approval/*` 事件。确认回执无法持久化则不 grant；业务已完成但完成回执失败时返回明确审计警告，先查询现状，**不得重试已完成操作**。

认证 browser peer 不是物理人工动作证明；可信浏览器被攻陷或同 UID 恶意插件不在隔离保证内。固定 argv Python 子进程仍通过手工策略/路径检查执行，未新增 OS `sandbox.confine`，不能宣称操作系统级子进程隔离。

同一论文的阅读稿跨越不同项目范围（含通用稿与项目稿）时，省略 `reading_id` 会返回 `ambiguous_reading`。应询问并明确选择阅读稿，再准备计划；不能自动用项目 B 的最新稿替项目 A 归档。

## 启用：由人类操作，不自动重启当前服务

### 1. 选择文档根并初始化

初始化与换库使用 `literature_setup`：无参数按所选根当前配置创建缺失目录；`vault` 接入已存在绝对目录，`standalone:true` 改回 `<root>/vault`。原生路径变化请求真实宿主审批，不保证弹窗；原生无配置变化的初始化不加审批。网页初始化/换库始终先预览再确认，展示 root、当前/目标 vault、settings 与影响，缺少 `.obsidian` 时仅警告。拒绝、取消、无通道、过期或配置/权限变化则停止，不自动重试。

配置持久化在 `<root>/settings.json`（0600，`{"version":1,"vault":...}`），属于本机文件、不随资料同步。插件每次调用都会重新读取，因此改配置后无需重启；宿主 overlay 里显式写的 `vault` 优先级更高。默认 `root` **不在代码仓库内**：`$DSH_LITERATURE_ROOT`，否则 `$XDG_DATA_HOME/literature-workbench`（通常 `~/.local/share/literature-workbench`）。没有配置 `vault` 时文档在 `<root>/vault/Literature/`，状态在 `<root>/state/`，保留原独立库行为。这样仓库可以安全公开，数据与审批密钥不进入版本控制。

若希望在**已有 Obsidian vault 中直接引用文献**，配置宿主 `vault` 为该库的绝对目录：文档进入 `<vault>/Literature/`，无需复制到第二套库；计划、审批密钥、锁、审计等仍留在外部 `<root>/state/`，不随 Obsidian 文档同步。例如：

```yaml
- insert:
    - id: preset-literature-research
      name: './preset.js'
      config:
        root: '/absolute/path/to/a/workbench'
        vault: '/absolute/path/ToVault'
        python: 'python3'
        timeoutMs: 60000
        projectRoots:
          my-project: '/absolute/path/to/project-source'
```

宿主 `root` 配置若显式固定则不可绕过；否则模型可用公共 `library_root` 选择本次安全绝对数据根，不改变全局默认。有效 `vault` 由宿主固定配置（最高优先级）或所选根的 `settings.json` 决定；用户换库经 `literature_setup` 的原生审批或网页确认保存，不能手工改配置。模型不得传会话身份、模式或批准字段。CLI 的 `--vault` 是宿主内部传输项，不是额外授权；工具 `library_root` 在传给 Python JSON 前会剥离。

**接入模式的边界：**

- 目标 vault 必须已经存在且为目录；先由用户在 Obsidian 中创建/打开，工作台不会替用户创建这个 vault。初始化只建立受管理的 `Literature/` 子目录及外部本机状态。
- `<vault>/.stignore` 不存在时也不创建，已存在时不覆盖；既有忽略规则、Syncthing 配置、`.obsidian/` 与其他个人笔记保持不动。需要同步规则时由用户自行审阅合并。
- `root` 不得等于 vault 或位于其中，vault 也不得等于/位于 `<root>/state/`，避免状态与密钥混入文档；不要用符号链接绕过边界。
- 冲突检测仅针对 `<vault>/Literature/`，不会扫描、改名、合并或声称检查了整个 Obsidian 库的其他笔记。已有受管理目标也不覆盖，遇冲突停止并报告。
- 用 `literature_status` 核对实际 `root`、`vault`、`state` 与 `vault_mode`：外置接入目录为 `attached`，默认 `<root>/vault`（包括显式指定同一路径）为 `standalone`。上述不写 `.stignore` 保证针对 `attached`，不要把默认独立库模式误当接入模式。

`literature_setup` 的路径校验发生在请求审批/确认之前：必须是已存在目录、不是符号链接、不是 `/` 或用户主目录、`root` 不在其内、它也不在 `state/` 内；只读会话或两个根不在会话工作区内会直接 `FS_SANDBOX_DENIED`，不打扰人工确认。等待期间配置若被改动返回 `SETTINGS_CHANGED`，损坏的 `settings.json` 返回 `SETTINGS_INVALID` 且不会被覆盖。

CLI 实现仍固定来自插件旁的代码包，与数据根分离，不可配置任意脚本或 action。`workspace-write` 写入需同时覆盖 `root` 和文档根，详见上节；配置外置 vault 不是额外写授权。

`projectRoots` 可省略；它是人类维护的项目 slug → 绝对源目录映射，仅为 `@projects/<id>/...` 受控只读路径提供根。不改变库 root、vault、会话 cwd 或写策略；映射不会传给 CLI，也不保存/同步进中央文献库。

### 2. 只校验组合配置，不启动服务器

在项目根目录手动运行：

```bash
mkdir -p literature-workbench/dsh-plugin/.validation/home
DSH_HOME="$PWD/literature-workbench/dsh-plugin/.validation/home" \
  dsh --profile web \
  --patch "$PWD/literature-workbench/dsh-plugin/cordis.patch.yml" \
  --dump-config
```

该隔离 `DSH_HOME` 避免触碰现有用户配置。此命令已在当前安装的 DSH `0.2.1-rc.2` 校验成功；输出包含 `preset-literature-research` 和本地 `preset.js` 文件 URL。

**`--dump-config` 只验证补丁解析和配置组合，不启动服务，也不证明真实 GUI 中已经加载/选用了预设。** 注册器动态声明预设，具体工具名单由测试和运行时检查验证。

### 3. 在现有宿主启动配置中加 overlay

由人类决定何时停止并重启现有服务，在原来的启动命令中添加本地补丁；保留原来的环境、端口、账户及其他必要选项。例如：

```bash
dsh --profile web --patch /home/bunnylutts/projects/dsh/literature-workbench/dsh-plugin/cordis.patch.yml
```

这是**现有宿主的启动命令示例**，不要在已有服务运行时直接启动第二个服务器。实际启用时不要使用上一步的隔离 `DSH_HOME`，否则那是另一套空白配置，而不是你的现有服务。启动器参数须放在内层应用参数之前。

文件、源码改动或本文示例不证明当前 GUI 已加载新版本。以管理器实际状态、现有 Host 模块缓存和刷新后的页面验证为准；部署重启需另获人类许可，不能自动另启服务器，也不代表已接入任何真实 Obsidian vault。

### 4. 创建新会话并选择“文献研究”

选择 `literature-research`，会话工作区可以是任意项目；已保存的项目描述和配置的共享库不随 cwd 改变。预设显式 bundled 目录指向代码布局中唯一的 `../../.agents/skills/literature-workbench/`，可跨工作区发现，既不复制 Skill，也不把该目录的其他同级私有技能当作全局 bundle 导出。分发或移动时应保留工作区 `.agents/skills/literature-workbench/` 与 `literature-workbench/dsh-plugin/` 的相对布局。

需要写共享库时，首推人类选择同时包含工作台 `root` 和实际 Obsidian `vault` 的写入工作区，再通过宿主 `projectRoots` 映射读取选定项目源码；在其他越界的代码工作区仍可安全查询中央项目/论文，但不能保存或导出。**已有会话会保留自己的预设组成，不会自动变成受限模式。**

先验证：

- 可以加载项目 Skill，并调用 `literature_status`/`literature_list`。
- 原生工具列表没有 bash、通用 read/write/edit、run_code、委派或任务板执行。
- 拒绝一次正式归档确认，不应出现正式文件。
- 批准一次新的有效计划，应只新建对应正式记录。
- 没有全文时不能标记为 full_text；完整 nature-paper-card 需官方准备/审计脚本，本模式不能执行，不得假称已完成。

## 测试

插件目录中执行：

```bash
npm test
```

单元测试与真实 Python CLI 往返测试会运行。测试各自使用隔离 `.validation/`、`/tmp` 或经用户许可的 `/mnt/c/Documents/tmp` 唯一子目录，清理前验证精确目标；不写正式库、真实个人笔记或全局配置。新增权限矩阵与浏览器确认 Host 测试使用后者，纯客户端协议测试只执行生产 transport 工厂与明确标注的协议 fixture，不模拟 React/DOM，也不声称真实浏览器点击。

如需运行实际已安装宿主 API 集成测试，额外指定安装包目录：

```bash
DSH_PNPM_ROOT=/home/bunnylutts/.local/share/pnpm/global/v11/18555-18e03b1a95385fd7-0/node_modules/.pnpm \
  npm test
```

宿主集成测试使用实际 `ToolRuntime`、`ApprovalService`、`SkillRegistry`、`FileSystemSkillProvider`、`SandboxPolicyService` 和 JSON Schema 校验器；UI 答复与策略投影输入使用受控 stub，不冒充已经在浏览器点击批准。技能 provider 测试仅发现隔离 fixture 与显式随代码提供的单个 workbench Skill，不扫描其他真实私人目录；单技能 bundle 测试关闭默认根，验证无关 cwd 仍可发现且未来同级私有技能不会被导出。未设置此环境变量时这些测试明确标记为 skipped。

覆盖：schema/参数注入、只允许精确业务动作、全局工具隐藏、额外作用域工具执行被拒、原生展示、真实审批审计、拒绝/取消/无审批服务、审批等待、计划变化、CLI 去重、静态归档快照、重复提交、文档白名单与技能 provider、Unicode 分页、路径/符号链接/编码/体积边界、宿主写策略与审批期间降权，以及真实只读 CLI 的文件指纹不变性。
