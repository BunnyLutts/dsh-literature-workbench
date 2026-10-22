# 文献助手工具指南 0.3.3

这是受限模式可读的固定说明，不是任意文件操作入口。加载 `literature-workbench` Skill，然后确认库状态与当前宿主权限。库不会跟随会话工作区自动新建；项目关联独立于论文身份。

全部 13 个工具都有可选公共参数 `library_root`：只填用户明确选择的安全绝对数据根，省略保留共享默认库。它只选择本次位置，不改变全局/会话默认、不迁移或合并资料、不授予权限。宿主显式固定 `root` 时，不同选择返回 `LIBRARY_CONFIG_LOCKED`；固定 `vault` 也不能绕过。GUI 的选择仅影响该页面调用，模型访问同库时每次仍须显式传入 `library_root`；不要按项目或 cwd 擅自另建库。

## 13 个工具

| 工具 | 作用与输入 |
|---|---|
| `literature_status` | `{}`，检查初始化、论文/项目/关联数量、冲突、PDF 提取可用性。 |
| `literature_list` | 可选 `query`、`status`（`inbox`/`archived`）、`limit`（1–100）、`project_id`。项目筛选只返回已显式关联的论文。 |
| `literature_read` | `paper_id`、`path`、`project_id` 三选一。文件路径读取可用 `offset`（0起）、`max_chars`（1–50000）；按 `next_offset` 继续。项目视图返回最新描述、有限历史版本和关联，并明确报告截断。 |
| `literature_save_candidate` | 必填 `title`、`authors`（未知用空列表）；`doi`/`arxiv_id`/`source_url` 至少一个。摘要用 `abstract`。重复论文返回同一个 ID；不是项目关联操作。 |
| `literature_save_reading` | 必填 `paper_id`、`source_level`、`summary`。可选 `methods`、`limitations`、`relevance`、`claims`、`source_ref`、`project_id`。项目稿会绑定当前项目描述版本，不自动建立关联。 |
| `literature_save_digest` | 必填 `title`、`body`；可选已存在的 `paper_ids`、`project_id`。项目简报绑定描述版本，不自动关联其中论文。 |
| `literature_save_project` | 必填 `project_id`、`name`、`research_question`；可选 `description`、`keywords`、`exclusions`。仅保存用户认可、适合同步的最小研究描述。 |
| `literature_list_projects` | 可选 `query`、`limit`（1–100），返回项目摘要及最新版本标识。完整描述用 `literature_read`。 |
| `literature_link_project` | 必填 `project_id`、`paper_id`、`relevance_reason`（最多5000字符）；可选 `relation`：`related`、`background`、`baseline`、`method`、`dataset`。新增独立关联，自动绑定当前项目描述版本。 |
| `literature_setup` | 无参数=按所选库当前配置初始化；`vault`=接入已存在的绝对 Obsidian 库；`standalone:true`=改回工作台 `vault/`。原生换库请求宿主审批；网页连初始化也须两步用户确认。 |
| `literature_export_bibtex` | 可选 `paper_ids` 或 `project_id`（二者不能同时给）。只导出已归档论文，新建不可覆盖的 `Literature/99-exports/references-<hash>.bib`；相同内容重复导出返回 `duplicate:true`。 |
| `literature_prepare_archive` | `paper_id`，可选 `reading_id`；返回准确预览、目标、计划编号、哈希和15分钟有效期。 |
| `literature_archive` | 必填 `plan_id`，另可传公共 `library_root`；原生请求真实宿主 ApprovalService。模型不能填批准字段或网页确认凭据。 |

## 初始化与配置

- 需要建库或换库时用 `literature_setup`，不要要求用户改宿主配置文件或手工跑命令。无参数即可创建缺失目录，可反复调用。
- 工作台根默认在代码仓库外：`$DSH_LITERATURE_ROOT`，否则 `~/.local/share/literature-workbench`；仓库里只有代码，`state/`、`vault/`、`settings.json` 不进版本控制。
- 配置保存在工作台根的 `settings.json`（本机文件，不随资料同步，权限 0600），内容为 `{"version":1,"vault":...}`。宿主 overlay 里显式配置的 `vault` 优先级更高；模型不能编辑这个文件或 overlay。
- `vault` 只转达用户给出的现有库绝对路径。原生换库调用真实 ApprovalService，不保证弹窗或可完成审批；原生路径未变的初始化不再询问。网页初始化/换库始终先展示纯文本预览，用户再次点击确认才执行。拒绝、取消、无通道、过期或配置/权限变化都停止，不自动重试。
- 只接受已存在的目录：相对路径、不存在、符号链接、`/`、用户主目录本身、工作台根位于库内、库位于本机 state 内都会被拒绝。缺少 `.obsidian` 只作提示，由用户确认是否真是 Obsidian 库；工具不会替用户创建库。
- 权限仍由宿主策略决定：`workspace-write` 下工作台根与库都要在会话工作区内，否则先失败、不弹批准。允许只读查询，但只读会话不能改配置。
- 命令行等价操作：`settings` 读取、`save-settings` 写入、`init` 初始化。配置好后 `--root` 单独使用即可，`--vault` 仅在需要覆盖时由宿主传入。

## 文献库位置与 Obsidian 库

- 每次先按 `library_root` 或共享默认选择数据根，再读取该根的 `settings.json`；宿主固定 `vault` 优先。未接入时文档在 `<root>/vault/Literature/`，接入后在 `<vault>/Literature/`，本机 `state/` 仍留在所选数据根。换文档库使用 `literature_setup`，不手工改配置。
- 接入模式不会创建 Obsidian 库、不会写 `<vault>/.stignore`、不会改动已有规则；请人工按需合并同步忽略规则。工作台根目录不能位于库内，库也不能位于本机状态内。
- `status` 返回实际 root、`vault_mode`（`attached`/`standalone`）、`vault`、`state`，以及 `data.access={mode,workspace_root,can_write,reason_code,reason}`；工作区来自真实会话策略。同步冲突只检查 `Literature/` 子树。
- 切换库后旧记录不会自动搬移；换库前先确认新库内容。

## 引用

- 归档笔记保留稳定文件名 `p-<hash>.md`，并在属性中写入 `citekey` 与 `aliases`，因此可在 Obsidian 里直接写 `[[Author2024Keyword]]` 引用。
- 笔记正文的“引用”小节给出 Obsidian 链接、纯文本行和一个 bibtex 代码块；`literature_read` 读取论文时也会返回同样的 `citation`。
- 引用键由已保存的作者、年份、标题机械生成，非拉丁作者名可能退化为 `paper<ID前缀>`；同名冲突自动加后缀。生成内容不是经过校验的期刊格式，投稿前必须人工核对。
- `literature_export_bibtex` 只使用库中已有元数据，不联网、不补全、不验证；只导出已归档论文。批量引用可先筛选项目再导出。
- 不要把引用文件当成事实核验结果，也不要让它覆盖已有 `.bib`：每次导出都是新文件。

## 跨项目流程

- 通用研究不需要项目。不要用目录名或当前工作区猜测 `project_id`。
- 项目编号是稳定的小写标识，匹配 `[a-z][a-z0-9_-]{0,63}`；显示名称可以用中文。
- 先读取已有描述；必要时将用户确认的最小问题、关键词和约束保存为项目版本。相同内容幂等，改变内容新增版本，不改旧文件。再次提交旧内容不会把最新版本回滚。
- 候选中保存可复用的书目信息。项目采用理由放在 `literature_link_project`；同一 DOI 被 A、B 项目找到，只保留一份候选、两份独立项目关联。
- 建立关联要显式调用关联工具，包括候选返回 `duplicate:true` 的情况。保存项目阅读稿或简报并不自动建立论文成员关系。
- 新理由或新项目版本产生新关联记录，旧记录保留；修改 B 的理由不改 A，也不改公共候选。当前实现不自动删除旧关系。
- 项目检索过程可保存为项目简报：在正文记录实际检索式、来源、时间范围、筛选依据和选中论文。程序自动绑定项目版本，但不会自动捕获联网检索日志。
- 原始项目源码、本机绝对路径、账号或密钥不得自动复制到共享库。文件名检查不能保证正文没有秘密；用户应审核上下文文件与拟保存摘要。

## 受控读取命名空间（仅原生插件）

- `Literature/...`：固定文献库内的资料。
- `@workbench/README.md`、`@workbench/TOOLS.md`：随代码提供的固定说明。
- `@skills/<白名单技能名>/<相对资源路径>`：通过宿主技能服务定位参考文本，不扫描私人目录。
- `@project/context`：当前会话原始工作区的最小项目描述、允许文件名和配置哈希。它不读取 README 或源码正文，也不自动注册项目。
- `@project/<文件>`：显式读取项目配置允许的文本文件。
- `@projects/<project_id>/context`、`@projects/<project_id>/<文件>`：读取宿主人类配置 `projectRoots` 中明确登记的项目；模型不能填写本机根目录。映射不进入共享资料。

当前项目配置固定为 `.literature-project.json`，字段为项目描述字段加可选 `context_files`。配置最多64KiB，允许文件最多16项。没有配置时不推断项目身份，只允许显式读 `README.md`；提供 `context_files` 时按其精确列表。资料文件最多1MiB、必须是安全路径下的普通UTF-8文本，拒绝资源符号链接、隐藏或疑似凭据路径、遍历和二进制内容。显式读取脚本文字不代表可以执行脚本。登记项目的配置身份不一致时停止。

命名空间不属于 Python CLI；CLI 的 `read` 只接受文献库路径或已保存记录选择项。Skill 从插件随包路径发现，不需要复制到每个项目或写入全局技能目录；移动工具时应保留说明中的目录布局。

## 宿主权限与只读

- `library_root` 与宿主 `root` 配置只选择位置，**不是写入授权**。当前 DSH 没有持久额外可写目录的授权 API，不能伪造白名单。
- 推荐从任意工程会话安全查询共享资料，保存时使用库位于其可写工作区内的专用文献会话。该会话可通过人类登记的 `projectRoots` 读取外部项目，不必把项目移入文献库。
- 人类明确选择 `danger-full-access` 的受限会话也可写配置库，但模型不得自动升级、换模式或恢复通用执行工具。
- 写操作需要可靠的当前会话策略，且工作台根目录与资料库（配置的 Obsidian 库或默认 `vault/`）都必须位于可写工作区内。已知只读或任一路径越界返回 `FS_SANDBOX_DENIED`；策略不可确定返回 `FILE_POLICY_UNAVAILABLE`。请求批准前、等待后均复查；批准不提升文件权限。
- 库在别的 Obsidian 位置时，其他工作区仍可安全只读；保存请在包含该库的可写会话中进行，或由人类在终端执行 CLI。
- 状态、项目列表、已有UTF-8文本和上下文命名空间可安全只读。文献读取使用已有共享锁，不初始化、不写审计或回执、不建临时文件；PDF提取因需快照而返回 `read_only`。请改用已有文本或让用户选择合适会话。

## 网页确认与原生审批

网页 `setup`（包括初始化）和 `archive` 经专用可信浏览器 RPC：纯文本预览 → 用户再次确认或取消。不调用模型 ApprovalService、不要求模型回合；实际文件策略允许时，`danger-full-access` + 模型审批 `never` 也可网页确认，策略本身不变。原生换库/归档仍走真实 ApprovalService，`never`、无回合或通道不可用可能拒绝；answerer 可能来自机器，`allowed-once` 不是通用人工来源证明。不保证弹窗，不建议 `/permission ask` 或 Auto，不从聊天“yes”或 JSON 推断授权。

网页计划 2 分钟且一次性，绑定会话、实际 root/vault、当前旧配置及精确 reason/hash；核心归档计划 15 分钟独立。变更、取消、过期或失败后停止，不自动重试；确认凭据不属于 Tool 或 `/literature` 参数。网页选择不是会话默认，模型须重复传同一 `library_root`。

确认摘要/结果留在宿主 JSON Kv 单元 `literature_workbench_user_confirmations` 的 `receipts` 表，不存令牌、不伪造原生审批事件。确认回执失败不授权；业务已完成但完成回执失败时先核对状态，不重试。浏览器 peer 不证明物理人工动作，浏览器被攻陷/同 UID 恶意插件不在隔离保证内。固定 argv Python 子进程仍靠手工策略和路径校验，未增加 OS `sandbox.confine`。

## 证据与归档

- `metadata_only` 的 summary 只接受 `仅元数据；未取得摘要或全文，无法判断方法、结果和局限。` 或 `Not assessable from metadata only.`；分析字段与claims为空。
- `abstract_only` 必须已有真实摘要；证据为摘要原文，定位为 `abstract` 或 `摘要`。
- `full_text` 必须引用真实导入的文献资源；编号结构锚点或PDF页定位要能在来源中核对。程序不验证科学语义蕴含或论文真实性。
- 正式归档须走上述受保护确认路径，只新建文件、不覆盖已有正式笔记。使用项目阅读稿时注明其项目与版本，不把论文永久划为某一项目专属。
- 同篇论文存在不同项目范围的阅读稿（包括通用稿与项目稿并存）时，不指定 `reading_id` 会返回 `ambiguous_reading`；先核对项目及版本，再显式选择，不默认采用另一项目的最新稿。
- 输入按不可信文字保护渲染。正式记录保存批准快照，不动态嵌入草稿；预览最多200KB，超限失败而非截断批准。
- 中断恢复只补本机回执，不重写Vault。成功带 `warnings` 时先查状态，不盲目重复写入；同步冲突保留并人工处理。

## 常见错误

| 错误 | 正确处理 |
|---|---|
| `vault_not_found` / `VAULT_NOT_FOUND` | 库目录不存在或不可用；请用户确认路径并先在 Obsidian 打开该库，不要自行创建、猜测或改配置。 |
| `VAULT_UNSAFE` | 路径是符号链接等不安全形式；请用户改用真实目录，不要绕过。 |
| `SETTINGS_CHANGED` / `SETTINGS_INVALID` | 等待期间配置变化或设置损坏；先停止，重新读取并由用户核对当前配置，不自动重试或强行覆盖。 |
| `not_archived` | 只有已人工确认归档的论文才能导出引用；先完成归档，不要伪造条目。 |
| `ambiguous_reading` | 同篇论文有多份不同项目范围的阅读稿；先列出并请用户选择 `reading_id`。 |
| `sync_conflict` | 保留冲突文件，请用户处理，不自动删除或合并。 |
| `read_only` | 安全只读路径不能提取 PDF；改用已存在的授权文本，不创建快照绕过。 |
| `FS_SANDBOX_DENIED` / `FILE_POLICY_UNAVAILABLE` | 停止写入，说明需在可写会话或由人类执行；不自动提权。 |

## 同步

同步对象是资料库本身：未接入时为工作台 `vault/`；接入 Obsidian 后即该库（其中含 `Literature/`）。项目最小描述、独立关联、草稿和论文属于共享资料；本机 `state/`、`projectRoots`、运行配置、计划、锁及密钥不属于同步内容，库中也不会有它们。一份库仍只有一台自动化写入主机，其他设备可阅读与人工编辑，换设备前先等待同步。接入模式不写 `.stignore`，忽略规则由人类自行合并。
