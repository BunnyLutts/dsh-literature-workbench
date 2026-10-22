# 文献工作台 0.3.3：DSH × Obsidian × Syncthing

一套文件优先的计算机文献工作流。**一份共享书架，多个项目清单：论文只存一次，各项目分别记录为什么有用。** DSH 找与读，Obsidian 看与记，Syncthing 同步资料；正式收录必须经过受保护的确认流程，网页确认与原生工具审批的来源不同（见下文）。没有具体项目也能做通用研究，不要求你先建立项目。不会替换现有知识库或修改全局 DSH / Syncthing 配置。

## 0. 推荐：一个插件完成常用操作

`0.3.3` 把管理界面、13 个业务工具、受限“文献研究”预设、工作台 Skill 和 Python 核心打包为一个可安装 DSH bundle。普通会话的其他工具不会被全局限制。

1. 安装并启用后，打开侧栏 **文献工作台**，选择操作会话；也可直接打开会话的 **文献工作台** 视图。
2. 先核对实际 root、vault、工作区与权限。空白库位置保留共享默认库；也可明确选择其他数据根。选址与查询不建库、不迁移资料。首次使用点击 **初始化当前文献库**，核对纯文本预览后再次确认；已有 Obsidian 库可在 **设置与帮助** 接入，流程相同。
3. 在 **收录文献** 填写已核实元数据；在 **研究项目** 保存研究问题。候选去重后，在详情中显式关联项目。
4. 从文献详情进入 **阅读草稿**；查看实际来源层级与引用，选择具体阅读稿，再 **预览归档**。归档不等于已读或已核验。
5. 按标题/作者/主题/标识符及项目筛选，在所选范围内导出已归档文献的 BibTeX。

安装持久保存在当前 DSH profile，影响其中所有会话；安装本身不初始化、迁移或修改资料库。网页初始化/换库/归档使用可信浏览器专用的两步确认，不调用模型 ApprovalService，也不需要正式模型回合；实际文件策略允许时，`danger-full-access` + 模型审批 `never` 仍可由网页用户确认，无需改变任何策略。原生工具换库/归档仍走真实 ApprovalService，`never`、无活动回合或通道不可用可能拒绝，不保证出现审批窗口。

开发者从 `dsh-plugin` 目录执行 `npm run bundle` 得到完整 `.tgz`；将实际生成的包路径填入 DSH 插件管理器的“添加插件”。该包可脱离本仓库运行，不需要手工复制 Skill 或另开服务；不要把源码直接 `npm pack` 当成完整 bundle。已有链接模块的缓存可能需要重启现有 Host 才生效，须另行取得人类许可；刷新页面不保证清除 Host 模块缓存。需要 Node ≥22、Python 3（POSIX 主机）；PDF 提取另需可选的 `pdftotext`。完整精读、在线检索和下载依赖相应已安装能力，不代表已自动接通所有来源。

## 1. 已实现的组件，各管什么

| 组件 | 作用 | 不要误解为 |
|---|---|---|
| 随包 Skill `literature-workbench` | 跨工作区统筹检索、项目关联、证据范围和归档，复用已有研究技能 | 安全沙箱、全局安装或所有外部来源已接通 |
| `literature-research` 受限预设与原生工具插件 | 提供专用文献操作，限制通用 shell、文件修改和代理绕过 | 文件存在就已在当前服务/会话启用 |
| Python CLI | 固定目录、校验输入、去重、保存草稿、准备归档计划 | 自动检索引擎或 DOI 真实性验证器 |
| Obsidian + Syncthing | 阅读、个人笔记与多设备文件同步 | DSH 服务同步、实时协同编辑或独立备份 |

启用 bundle 后，“文献研究”模式可在任意会话工作区选择；已有会话不会自动切换为受限预设。预设只加载随包的唯一工作台 Skill，不依赖当前项目自动发现，不复制全局技能或导出同级私人技能。源码开发模式保留原相对布局；可分发包已内含全部本地运行资源，移动时只需保留完整包。启用与安装应以 DSH 插件管理器返回的实际运行状态为准。

### 四个位置，不要混淆

| 位置 | 含义 |
|---|---|
| 代码包绝对位置 | 插件、CLI 和随包 Skill 所在位置；不随当前项目变化。 |
| 工作台 root | 数据根：`settings.json`、`state/`（锁、计划、密钥）与默认资料库。**默认不在代码仓库内**：`$DSH_LITERATURE_ROOT`，否则 `~/.local/share/literature-workbench`。 |
| Obsidian vault | 实际资料库；默认 `<root>/vault/`，也可指向已存在的 Obsidian 库。文献固定放在其中 `Literature/`。 |
| 会话工作区 | 当前代码项目或同时包含 root 与 vault 的目录；决定宿主文件策略，不自动切换资料库。 |

换工作区后，可以继续读取共享库里已保存的项目描述和论文关联；但**库地址配置不等于写权限**。全部 13 个工具共同支持可选 `library_root`：只选择本次调用的数据根，省略保持共享默认，不按项目/cwd 自动建库，也不修改全局默认、迁移或合并资料。宿主显式固定 `root` 时，不同选择返回 `LIBRARY_CONFIG_LOCKED`，固定 `vault` 仍优先。GUI 选址仅影响该页面；模型后续访问同一非默认库，每次仍须显式传 `library_root`。

`status.data.access` 返回 `{mode, workspace_root, can_write, reason_code, reason}`；工作区取自真实会话策略，而不是库选择。网页据此禁用写操作，保留安全读取和刷新。

### 宿主权限与真正的只读模式

专用工具也必须遵守**当前会话的宿主策略**，不是插件可以绕过文件权限：

- 保存候选、项目/关联、阅读、简报、计划、归档和 BibTeX 导出都要求宿主实际写策略允许。`workspace-write` 要求 **root 与 vault 都在当前工作区内**，任一个在外就拒绝；当前宿主没有额外持久可写根 API，`root` / `vault` / `projectRoots` 配置不能替代授权。
- 任意代码工作区默认可安全查询共享库。要保存时，首推用户新建**同时包含 root 和 vault 的适当写入工作区会话**，用已保存项目描述或宿主项目映射研究目标项目。只有用户明确选择且宿主实际授予 `danger-full-access` 时才使用该策略；助理不自动切换或提权。策略缺失、未知、只读或不允许该库写入时停止写入。
- 人工批准只批准本次归档内容，不会提升会话权限。归档在最初检查计划/请求批准前先检查写策略，等待批准后每次继续操作前再检查；权限已变时不继续写入。
- `status`、`list` 和文本读取可以走安全只读路径；策略缺失、未知或 root / vault 任一个不在可写工作区时，也优先保留这类安全读取。它只打开已有锁作共享读取，不创建锁、不写审计、不恢复回执、不创建临时文件；未初始化或缺少必要本机状态时应报告，不静默初始化。固定文档与技能资源命名空间始终是独立只读，不因写策略缺失而被当成写操作。
- 只读模式不提取 PDF，因为提取需要受控来源快照。请改用用户已导入的 UTF-8 `.txt` / `.md` 来源，或由用户在明确可写的会话处理；不要为绕过限制改标证据范围。
- 只读执行方式由插件按宿主策略内部选择，不是模型可提交的参数。受限助手不能自行更换模式、扩大工作区或调用私有 CLI 参数提升权限。

| 权限相关错误 | 处理方式 |
|---|---|
| `FS_SANDBOX_DENIED` | 已知只读，或 `workspace-write` 下 root / vault 任一个在工作区外；停止写入、保留安全读取，不自动提权。 |
| `FILE_POLICY_UNAVAILABLE` | 宿主策略缺失、未知、解析异常或路径规范化失败；无法确认写权限就不写，由用户处理配置。 |
| `read_only` | 安全只读路径不能提取 PDF；改用已存在的授权 UTF-8 文本，不能创建快照或临时文件绕过。 |

## 2. 代码仓库与数据目录是分开的

代码可以被 Git 管理并公开分享，数据（论文、笔记、审批密钥）永远不进仓库：

```text
literature-workbench/               # ← 代码仓库（可公开）
├── .agents/skills/literature-workbench/SKILL.md   # 随包 Skill
├── bin/                             # CLI 入口
├── literature_workbench/            # Python 实现
├── dsh-plugin/                      # 原生工具与受限预设
├── config/ examples/ tests/         # 模板、虚构示例、测试
├── README.md TOOLS.md AGENTS.md VERIFICATION.md
└── .gitignore                       # 忽略 state/ vault/ settings.json

~/.local/share/literature-workbench/   # ← 数据根 root（默认，不在仓库内）
├── settings.json                    # 可选：插件内配置的库路径（0600）
├── state/                           # 锁、计划、审批密钥、审计
└── vault/                           # 默认独立资料库（接入 Obsidian 后改用外部库）
    └── Literature/
        ├── 00-config/  10-raw/{candidates,readings,digests,projects,project-links,runs}
        ├── 20-papers/                    # 人工确认后新建，不覆盖旧记录
        ├── 30-notes/  40-topics/         # 你的笔记与专题页
        ├── 90-assets/papers/             # 授权导入的来源文件
        └── 99-exports/                   # BibTeX 导出
```

- 默认 root 由 `$DSH_LITERATURE_ROOT` 决定，未设置时是 `$XDG_DATA_HOME/literature-workbench`（通常 `~/.local/share/literature-workbench`）。也可以用宿主 overlay 的 `root` 显式指定，适合放在会话工作区内（见下节权限）。
- 数据目录随时可整体备份/迁移；换机器时复制它即可继续用同一个库。
- 接入已有 Obsidian 库后，资料位于该库的 `Literature/`，`state/` 仍留在数据根，绝不进入 Obsidian 或同步目录。
- `.gitignore` 只是兜底：即使把 `root` 指回仓库，`state/`、`vault/`、`settings.json` 也不会被提交。
- 自动化主机使用 Linux/macOS（POSIX 文件锁），其他系统可同步阅读。不要用符号链接绕过边界。

## 3. 最短上手路径

以下命令给**人类在终端手动执行**，不是让受限智能体调用 shell。工作目录为本项目根。

### A. 初始化 / 查看空库

初始化默认写到数据根（不在仓库内），所以先确认位置：

```bash
printf '{}\n' | python3 literature-workbench/bin/literature.py settings   # 当前配置/有效库
printf '{}\n' | python3 literature-workbench/bin/literature.py init       # 创建缺失目录
printf '{}\n' | python3 literature-workbench/bin/literature.py status
```

需要换数据根时用 `--root` 或环境变量（不要在仓库内建库）：

```bash
export DSH_LITERATURE_ROOT=~/Documents/literature-state
```

若负责人已经初始化，直接查看状态即可。CLI 从 stdin 接收一份 JSON；成功输出 `{"ok":true,"data":...}`。失败返回错误信封并以状态码 2 退出，不应把失败当成功继续归档。

### B. 只在隔离库里试虚构示例

所有示例明确标注“虚构演示，非真实文献”，不提供伪造 DOI 或 arXiv ID。**不要把它们保存到你的真实库，也不要放入真实综述。**

```bash
printf '{}\n' | python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo init
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo save-candidate < literature-workbench/examples/candidate-fictional.json
```

保存返回后，复制实际 `paper_id`，用它替换 [阅读示例](examples/reading-abstract-fictional.json) 中的大写占位符，再提交 `save-reading`。同理，准备归档示例中的 `reading_id` 来自实际保存结果。占位符不是有效记录 ID，示例不能不替换就直接运行完整链路。

[候选](examples/candidate-fictional.json) ｜ [摘要阅读](examples/reading-abstract-fictional.json) ｜ [元数据占位](examples/reading-metadata-placeholder.json) ｜ [通用简报](examples/digest-fictional.json) ｜ [归档计划](examples/prepare-archive.json)

继续在同一个隔离库执行项目示例（先完成上面的候选保存）：

```bash
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo save-project < literature-workbench/examples/project-fictional.json
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo link-project < literature-workbench/examples/link-project-fictional.json
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo list-projects < literature-workbench/examples/list-projects.json
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo read < literature-workbench/examples/read-project.json
python3 literature-workbench/bin/literature.py --root /tmp/literature-workbench-demo list < literature-workbench/examples/list-project-papers.json
```

新项目示例内的固定 `paper_id` 仅对应上述虚构候选 URL，因而可按顺序直接试跑；真实文献必须使用保存操作返回的 ID。[第二项目描述](examples/project-secondary-fictional.json)与[第二项目关联](examples/link-project-secondary-fictional.json)演示复用同一候选；[项目阅读](examples/reading-project-fictional.json)与[项目简报](examples/digest-project-fictional.json)演示分析范围，不替代显式关联。

### C. 启用 DSH 受限模式

由人类按[插件启用说明](dsh-plugin/README.md#启用由人类操作不自动重启当前服务)配置并验证，在原宿主启动配置中加入项目补丁，之后新建会话并选择 `literature-research`。**已有会话保留原有预设组成，不会自动变成受限模式。** 先确认出现下面的专用工具、通用 shell/文件修改工具不能调用，再使用真实文献。

**本 README 的存在不代表插件已在当前 GUI 激活。** 不能以“说明文档已写好”替代启动配置和实际工具检查。

### D. 初始化与接入现有 Obsidian 库（推荐在会话里完成）

**初始化已经内置到插件里**：选“文献研究”后直接说“初始化文献库”，助手调用 `literature_setup`（无参数）创建缺失目录，不需要再手动跑 `init`。

接入现有 Obsidian 库时，提供用户确认的绝对路径。网页在“设置与帮助”展示包含工作台根、当前/目标库、配置文件位置与影响的纯文本预览；只有再次点确认才执行，取消不写入。模型调用 `literature_setup` 换库则请求真实宿主 ApprovalService，不保证弹窗或可完成审批；拒绝、取消、策略不允许或配置变化都停止。原生无配置变化的初始化无需额外审批，网页初始化仍须两步确认。

也可以由人类直接改宿主 overlay（效果相同，且优先级更高）：

```yaml
config:
  root: '/absolute/path/workbench'
  vault: '/absolute/path/MyVault'
```

省略 `vault` 保留所选根的有效配置；尚未接入时才用 `root/vault/`。配置好后 `--root` 单独使用即可，`--vault` 只在需要临时覆盖时由宿主传入（不是工具授权参数；工具换库使用 `setup.vault`）。手动等价命令：

```bash
# 查看当前配置
printf '{}\n' | python3 literature-workbench/bin/literature.py --root /abs/workbench settings
# 写入库路径（null 表示回到工作台内 vault/）
printf '{"vault":"/absolute/path/MyVault"}\n' | python3 literature-workbench/bin/literature.py --root /abs/workbench save-settings
# 创建缺失目录
printf '{}\n' | python3 literature-workbench/bin/literature.py --root /abs/workbench init
```

`settings.json` 在工作台根、权限 `0600`、**不随资料同步**；宿主 overlay 的 `vault` 优先于它。工具不会替你创建 Obsidian 库，也不会写 `.stignore`。

- 库必须已经存在；缺失返回 `vault_not_found`，不会代建 Obsidian 库。文献只放在其固定 `Literature/` 子目录，不扫描、重写其他笔记；已有同名目录先核对。
- `state/` 留在工作台 root。root 在 vault 内、vault 在 state 内或 vault 路径含符号链接时返回 `unsafe_path`，不要以链接绕过。
- 接入模式**不写 vault 的 `.stignore`**。初始化返回 `syncthing.stignore_written:false` 和人工合并建议，已有规则不变；`status` 的 `vault_mode`、`vault`、`state` 可核对实际位置。冲突检查只扫描 `Literature/`，其他笔记的同步冲突不阻塞文献操作。
- **改变 `vault` 配置不会搬迁既有记录**；不要假设当前独立库为空。先核对资料并备份，人工规划迁移，不能只改路径当作已经迁移。

### E. 两种日常入口

**通用研究，不建项目也能用：**“找最多 5 篇关于 RAG 效率的论文，先给推荐理由。”不提交 `project_id` 即可，原有阅读、整理和归档流程不变。

**按项目研究：**“继续项目 `demo-rag-efficiency` 的检索；先读已保存的问题，别把当前工作区当成目标项目。”

1. 列出/读取已保存项目；没有时由你确认最小描述，再 `save-project`。
2. 可选读取当前项目清单，按需选择文件补充上下文；不能自动扫仓库或复制源码。
3. 候选按 DOI / arXiv ID / URL 全库去重；取得 `paper_id` 后，显式 `link-project` 写本项目用途。
4. 项目阅读与简报提交 `project_id`，自动固定当时的项目版本；**不会隐式建立论文关联**。
5. 归档先看预览再批准。若同一论文同时有通用/不同项目阅读稿，先明确选择 `reading_id`，不能默认拿另一个项目的最新稿。

同一 `project_id` 的描述变更会创建不可覆盖的新 `revision_id`；完全相同内容重复保存幂等，重新提交旧内容不回滚最新版本。这是**研究描述版本，不是 Git 提交、代码快照或实验环境版本**。关联理由是追加观察，固定当时项目版本，不覆盖候选或其他项目。

项目用途放在关联/项目分析里，不为了项目 B 改写公共论文或项目 A。项目检索的查询式、实际来源、时间范围、选中 ID、筛选理由和失败来源，请写进带 `project_id` 的简报正文；这不是自动网络日志或新检索引擎。

## 4. 专用操作与输入

CLI 动作使用连字符；原生工具使用下划线，例如 `save-candidate` 对应 `literature_save_candidate`。CLI 每次从 stdin 读一个 JSON 对象。

| CLI / 原生工具 | 输入要点 |
|---|---|
| `status` / `literature_status` | `{}` |
| `list` / `literature_list` | 可选 `query`、`status`（`inbox` / `archived`）、`limit`（1–100）、`project_id` |
| `list-projects` / `literature_list_projects` | 可选 `query`、`limit`（1–100），查询共享库已保存的项目，不读源码目录 |
| `save-project` / `literature_save_project` | 必填 `project_id`、`name`、`research_question`；可选 `description`、`keywords[]`、`exclusions[]` |
| `link-project` / `literature_link_project` | 必填 `project_id`、`paper_id`、`relevance_reason`（最多5000字符）；可选 `relation` |
| `read` / `literature_read` | `paper_id` / `project_id` / `path` 严格三选一；CLI 路径仅限 vault 中 `Literature/...`；路径分页 `offset` 默认0、`max_chars` 默认20000，上限50000 |
| `save-candidate` / `literature_save_candidate` | 必填 `title`、`authors` 字符串列表；`doi`、`arxiv_id`、`source_url` 至少一个 |
| `save-reading` / `literature_save_reading` | 必填 `paper_id`、`source_level`、`summary`；可选 `project_id`，证据见下文 |
| `save-digest` / `literature_save_digest` | 必填 `title`、`body`，可选 `paper_ids`、`project_id` |
| `prepare-archive` / `literature_prepare_archive` | `paper_id`，可选 `reading_id`；返回计划 ID、预览、有效期和内容哈希；当前有效期 15 分钟 |
| `archive` / `literature_archive` | `plan_id`；原生工具须取得本次宿主审批，网页另走两步用户确认 |
| `setup` / `literature_setup` | 可选 `vault`（已存在的绝对目录）或 `standalone:true`；无参数=按当前配置初始化。原生换库须宿主审批；网页初始化/换库均先预览再确认 |
| `export-bibtex` / `literature_export_bibtex` | 可选 `paper_ids[]` 或 `project_id` 筛选，不可同时提供；只导出已归档论文，需要写权限 |

共 13 个专用工具，每个都可另传 `library_root`（位置，不是授权）；Python CLI 的对应选址方式为 `--root`，不能把 `library_root` 放进 CLI JSON。`project_id` 为以小写字母开头、后接最多63个小写字母/数字/下划线/连字符的稳定标识，不由目录名推断。`relation` 为 `related`（默认）/ `background` / `baseline` / `method` / `dataset`。

读取项目返回最新描述及最多100条版本、关联和论文 ID，并给出总数/截断标记；论文读取会列阅读稿的项目范围。按项目筛论文时，关键词仍匹配公共论文信息，但关联理由只匹配本项目，不借其他项目理由命中；结果也会报告其他关联的 `project_ids`（附数量/截断标记），不要误以为论文只能属于一个项目。

项目版本文件位于 `Literature/10-raw/projects/<project_id>/project-<hash20>.json`，关联位于 `Literature/10-raw/project-links/<project_id>/project-link-<hash20>.json`。它们保存可同步的最小研究描述和用途，不自动复制清单 `context_files`、本机根路径或源码；不要把这些额外字段传给 `save-project`。

候选的可选字段：`year`、`venue`、`doi`、`arxiv_id`、`source_url`、`abstract`、`topics`、`publication_status`（`preprint` / `peer_reviewed` / `unknown`）、`relevance_reason`、`code_url`。候选没有 `summary` 字段；摘要使用 `abstract`。

阅读的可选字段：`methods`、`limitations`、`relevance`、`claims`、`source_ref`、`project_id`。`claims` 为 `[{"claim":"主张","evidence":"实际来源中的证据原文","locator":"真实定位"}]`。摘要证据的 `locator` 只能是 `abstract` 或 `摘要`；元数据级阅读不能包含科学证据主张。不要将未知字段当成保存接口已支持的能力。

### 在笔记里引用与导出

新归档笔记保留稳定文件名 `p-<hash>.md`，增加 `citekey` 和 `aliases: [citekey]`。收录后用 `literature_read({paper_id})` 取得 `citation` 中的 `citekey`、`obsidian_link`、`plain`、`bibtex`、`note`，复制实际 `obsidian_link` 到你自己的笔记即可。比如返回 `[[Vaswani2017Attention]]` 就可这样链接；这里只演示格式，不表示库中已有该论文。正式笔记的“引用”节也提供该链接、纯文本引用和 BibTeX 代码块，不需改文件名。

键由已有元数据中的 ASCII 作者姓、年份、标题词拼接；无法形成时回退为 `paper` 加论文 ID 前8位，同库重名加短 ID 后缀。**它不是核验结果或保证合规的期刊格式**，不补造缺失字段；引用前仍需人工或引文核验技能检查。

`literature_export_bibtex` 可按论文 ID 或项目导出已归档资料，生成新的 `Literature/99-exports/references-<sha20>.bib`。相同内容重复导出返回 `duplicate:true`，不会覆盖旧文件。显式传入未归档 ID 返回 `not_archived`；只读会话拒绝导出。整个过程只用已有元数据，不联网获取或验证。

[虚构导出输入](examples/export-bibtex-fictional.json)仅供隔离库试跑：对应虚构候选须先完成真实人工确认归档，否则应返回 `not_archived`，不是自动收录。手动命令的 action 为 `export-bibtex`；接入库时仍保留相同 `--root` / `--vault`。

### 受限模式如何读取操作说明与技能资源

原生 `literature_read` 在文献库路径之外提供以下**插件专用、只读**命名空间，专用工具总数为 13 个：

- `{"path":"@workbench/README.md"}`、`{"path":"@workbench/TOOLS.md"}`：只读取随工作台代码分发的两个固定文档（本说明与[操作指南](TOOLS.md)）；即使数据 root 改了，也不会变成读取任意 root 文件。
- `{"path":"@skills/nature-academic-search/manifest.yaml"}`：通过宿主实际技能来源读取白名单技能的安全相对资源。先用 `skill` 加载技能，再按其要求读取 manifest、core 和 references；不需要通用文件 `read`。
- `{"path":"@project/context"}`：只以当前真实会话的固定工作区为根，返回本机清单的最小描述、允许文件名、清单哈希；**不会自动读 README 或源码**。随后由你选择，再显式读 `@project/README.md` 等允许文件。
- `{"path":"@projects/demo-rag-efficiency/context"}`：在共享库写入会话中查看另一个项目，必须有可信宿主预先配置的 `projectRoots` 映射。之后只读该项目清单允许的 `@projects/<id>/<file>`；保存的中央描述本身不授予读源目录的权限，映射 ID 与本机清单不符即拒绝。

项目根的[清单模板](config/.literature-project.json)由人类审核后放到目标代码项目的 `.literature-project.json`，不是共享库配置。清单最多64 KiB，必填 `project_id`、`name`、`research_question`，可选描述、关键词、排除项和 `context_files`。文件名单最多16个：省略时仅允许显式读取 README.md；给出列表（含空列表）就严格按该列表。没有清单时描述为 null、仅允许显式读取 README.md，不猜目录名，不证明文件一定存在。

项目上下文不自动读取任何列出的文件。单源最多1 MiB，上下文响应总量最多200 KiB；项目源文档只读普通 UTF-8 文本，常见源码只有明确列入清单才可按文本阅读，永不执行。隐藏/凭据/越级路径、符号链接被拒绝；清单变化需重新读取上下文。工作台不自动同步原始源码、清单或本机路径；**你提交到共享描述/简报中的文字仍会被保存，因此只提交确认可同步的最小摘要**。

**本地读取许可不等于对外发送许可。** 公开检索只用你认可的抽象关键词；不要把私有代码、密钥、内网 URL 或保密原文放进搜索词、外部请求 URL。确需项目专有术语时先确认发送对象与内容，再征求同意。这是操作规则，不是已经实现的自动脱敏/防泄漏保证。

[宿主映射模板](config/project-roots.example.yml)只有虚构路径占位符，需人类审核替换；不是全局配置变更、模型参数或额外可写根。它可以让共享库写入会话读选定项目资料，不需要让模型拥有任意目录读取或自动提升权限。

技能白名单：`literature-workbench`、`nature-academic-search`、`nature-literature-pipeline`、`nature-reader`、`nature-paper-card`、`nature-downloader`、`nature-ref-verifier`、`agent-reach`。允许 `.md/.yaml/.yml/.json/.txt/.py` 文本，单资源最多 1 MiB；分页仍使用 `offset` / `max_chars`，按 Unicode 字符计算，每次最多 50000 字符。技能或来源不可用、宿主不允许模型调用时即报错，不回退扫描 HOME。宿主解析的合法技能根可规范化，但根内资源的符号链接、越界、编码路径和疑似凭据路径被拒绝。

**这些 `@...` 路径不能传给 Python CLI。** `.py` 只是文本阅读，不能执行；读取完整精读技能的脚本说明也不会获得运行脚本或安装依赖的权限。

### 证据范围与全文条件

- `metadata_only`：仅书目信息。`summary` 必须逐字使用 `仅元数据；未取得摘要或全文，无法判断方法、结果和局限。`，或英文 `Not assessable from metadata only.`；`methods`、`limitations`、`relevance` 必须省略或为空，`claims` 必须省略或为空列表。不要把自由分析塞进这些字段。通常无需保存这种阅读记录：没有阅读稿时，可直接为候选准备归档计划，待人类确认后收录已有来源信息，不生成阅读结论。
- `abstract_only`：只能分析已保存摘要；不能假装看过全文图表或消融。
- `full_text`：必须提供 `source_ref`，指向 `Literature/90-assets/papers/` 内实际存在的 `.txt`、`.md` 或可提取文本的 `.pdf`。
- PDF 文本提取依赖主机已有 `pdftotext`，不包含 OCR；输出限时、限量读取，超限失败。提取达到 500 页时保守地视为可能截断并拒绝，不能把“前 500 页”标为全文。普通路径读取结果若 `truncated:true`，需用 `next_offset` 继续；不能只读第一页就宣称全文已读。CLI 不自动安装依赖、不自动下载全文。
- 全文结构定位必须是带明确编号的格式，如 `Section 2`、`Figure 1`、`Table 3`，且来源中实际存在对应编号锚点；不能只填 `section` 或杜撰章节号。PDF 页定位还要核对引文是否位于该页。
- 证据原文与定位的存在性校验不等于主张得到支持：程序不判断科学语义蕴含，不验证整篇论文真实性，也不替代人工批判阅读。

全文文件由用户授权导入，当前专用工具没有任意文件上传/写入接口。不要为方便导入而让受限模式使用通用 shell。

### 正式归档不是普通写文件

1. 准备计划，展示准确的目标、内容与哈希。若返回 `ambiguous_reading`，先读论文列出的阅读稿及项目范围，请用户明确选择 `reading_id`；通用稿与项目稿并存也算歧义，不能悄悄选择最新稿。
2. 网页归档再准备专用确认预览，用户再次点击确认或取消；它不经过模型审批。该确认有效期 2 分钟、一次性，绑定同一会话、实际 root/vault、精确 reason/hash；配置操作还绑定原有配置。核心归档计划独立有效 15 分钟，两者不能互相替代。
3. 原生归档工具请求真实 ApprovalService，仅本次 `allowed-once` 能继续；宿主 answerer 也可能来自机器，不能把该结果当作全局“物理人工来源证明”。拒绝、取消、不可用、过期、内容/配置/权限变化或失败时停止，不自动重试，也不建议 `/permission ask` 或 Auto 来取得人类授权。
4. 人类终端 CLI 从 `/dev/tty` 展示预览并要求输入完整 `plan_id`；没有交互终端返回 `approval_required`。它不是受限助手的绕过入口。

网页确认凭据不属于任何 Tool 或 `/literature` 命令参数，不能暴露给模型；普通问答的“yes”、`approved:true`、历史“全权处理”也不等于授权。网页确认摘要/结果写入宿主 JSON Kv 的专用回执，不存令牌、不伪造原生审批事件；确认回执失败不授权，已完成操作的完成回执失败会明确警告，不得重试。可信浏览器 peer 不证明物理人工动作，浏览器被攻陷或同 UID 恶意插件超出本隔离边界。Python 仍是固定 argv 子进程加手工权限/路径校验，未新增操作系统 `sandbox.confine` 隔离。详见[插件安全契约](dsh-plugin/README.md#两类确认与审计)。本版本只创建新的正式记录，不覆盖已有正式笔记。**正式记录复制批准时的内容作为不可覆盖快照，不动态嵌入草稿；后续修改草稿不会自动改变已归档内容。** 底层宿主有私有执行路径，但不属于模型 API，也不在示例中暴露。

候选、阅读与简报中的不可信文字在生成 Markdown 时会转义 HTML、Obsidian 嵌入和代码围栏等语法，不允许用模型文案植入动态嵌入或活动 HTML。不要依赖这类语法排版；原始输入数据与经过保护的展示文本不必逐字具有相同 Markdown 形式。这是渲染保护，不是对来源真实性的保证。

遇到中断或警告时：

- 归档预览上限为 200 KB，超限明确报错，不截断后让你批准不完整内容。
- 操作成功但附带 `warnings`（例如本地审计写入失败）时，先查 `status` / `read`，不要盲目重复归档。
- 已按同一签名意图写入的正式文件，可以恢复缺失的本地回执，不会重写 vault；这不意味着普通过期计划可以用于新归档。
- 重复阅读可重建缺失的 Markdown 展示稿，但不会覆盖已经被人编辑的草稿；遇到内容冲突应先人工核对。

## 5. 如何复用已有研究技能

- `nature-academic-search`：检索与元数据，实际来源/API 是否可用需逐一确认。
- `nature-literature-pipeline`：发现和精选的工作方法；不能直接越过草稿区写正式库。
- `nature-downloader`：合法全文获取；不代表受限模式具备其要求的全部外部工具。
- `nature-reader`：来源关联阅读与问答；保留已有定位。
- `nature-ref-verifier`：真实引文逐项核验，不用虚构示例冒充核验结果。

**轻量阅读不等于完整 `nature-paper-card`。** 完整 Paper Card 固定 16 节，必须运行该技能随包的准备与审计脚本。受限模式没有通用执行权限时不能直接完成；应说明限制，让用户另开明确授权的会话处理，再导入结果，不能跳过脚本还宣称审计通过。

## 6. 研究主题与定时任务

初始化会创建空白 `vault/Literature/00-config/topics.json`，不预设你的研究方向。[主题模板](config/topics.example.yaml) 是供人类和智能体阅读的可选 YAML 配置示例，**不是核心 CLI 已接通的自动检索引擎**。审核后可由用户放入 `vault/Literature/00-config/topics.yaml`，再通过受控 `read` 读取。不要存 Cookie、API 密钥或机构账号。

先手动跑通一次“发现 → 阅读 → 确认归档”，再由用户在 DSH 任务板配置周期任务。建议每次最多 30 条候选、精选最多 5 条、最近 7 天重叠检索；不足不凑数。任务创建后要试跑、核验保存位置和重复行为。**当前模板不会自动创建任务，也未替你启用每日推送。**

定时执行必须使用相同受限配置；仅发现与草稿自动化，归档不能无人批准。自动化主机需要开机且 DSH 服务可用。

## 7. Syncthing：只同步资料，不同步运行状态

1. 可打开默认 `root/vault/` 作为独立库；已有 Obsidian 库则按上节配置 `vault`，文献直接位于同库 `Literature/`，不用另开一份库。
2. Syncthing 以**实际 Obsidian 库根**为资料同步边界，不是工作台 root；接入模式沿用你原来的同步设置，不自动修改。
3. 状态、归档计划、锁、缓存、依赖、密钥、宿主 `projectRoots` 映射和 DSH 配置留在主机。可同步的项目描述只保存你确认的最小摘要；不自动把项目仓库或源码复制到 vault。其他设备不运行同一个库的自动化写入。
4. 按需人工合并 [忽略规则模板](config/syncthing.stignore.example) 或初始化建议到实际库的 `.stignore`，不覆盖已有规则；接入模式完全不写该文件。
5. 换设备编辑前等同步完成。遇到冲突文件保留并人工处理，不让助理自动删除或合并。
6. 启用合适的文件版本控制，并另做独立备份。同步会传播误删，不等于备份。

Android/iOS 的同步客户端和后台运行限制需按实际设备验证。Syncthing 不会同步 DSH 任务、插件运行状态或实时编辑锁；不需要为同步资料把本地 DSH 服务暴露到公网。

## 8. 当前边界

这是第一版受控文件工作台，不是联网后立即自主运转的全功能管理器。没有自动连接你的真实库，没有自动安装依赖、启用插件、设置定时任务、修改同步规则或迁移旧笔记。先在隔离库验证，再连接真实资料。
