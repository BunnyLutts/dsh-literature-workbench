# 文献工作台（Literature Workbench）

[![CI](https://github.com/BunnyLutts/dsh-literature-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/BunnyLutts/dsh-literature-workbench/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@bunnylutts/dsh-literature-workbench.svg)](https://www.npmjs.com/package/@bunnylutts/dsh-literature-workbench)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/LICENSE)

一个 [DSH（DeepSeek Harness）](https://github.com/deepseek-ai/deepseek-harness) 文献管理插件：以已有的 Obsidian 库为数据层，保存论文元数据、分类主题、摘要、精读证据与阅读笔记；检索和合法下载仍由助手按 `nature-*` 技能完成，插件只负责落盘、去重与展示。

Literature Workbench is a DSH plugin backed by an existing Obsidian vault. It stores paper cards and reading notes as Markdown, keeps evidence linked to its source, and lets the agent read archived PDFs page by page on demand. No database, no background downloader, no extra runtime dependencies.

## 功能

- **8 个工具 + 随包技能**：普通会话即可用，不需要专用 agent preset。
- **Markdown 即数据**：论文卡片、专题笔记、BibTeX 都在 Obsidian 库里，可直接编辑与双链。
- **稳定去重**：按 DOI → arXiv ID → 标题查重，citekey 保持稳定。
- **论文页**：摘要/笔记分段阅读、作者与元数据胶囊、引用/附件侧栏，笔记可就地编辑并自动保存。
- **会话联动**：从论文页「开始讨论」发送一条可审阅的短消息；Agent 写回笔记后，讨论卡片与论文页会静默刷新。
- **按页读原文**：`literature_read_pages` 用本机 Poppler `pdftotext` 读取归档 PDF，返回物理页码、内容 SHA-256 与截断标记，不做隐式 OCR。
- **边界清晰**：不覆盖「我的笔记」，不绕过付费墙，不把下载成功当成已读全文。

## 要求

- 一个**已存在**的 Obsidian 库（插件不会替你新建库）。
- DSH 及插件管理器；当前验证环境为 DSH 0.2.1-rc.5，更新版本以实际安装结果为准。
- 按页读取 PDF 需要本机安装 Poppler（`pdftotext`）；没有时明确返回 `PDF_TOOL_UNAVAILABLE`。
- 开发与打包需要 Node.js >= 22（运行时不依赖 Node 包）。

## 安装

### 从 npm

在 DSH 插件管理器的安装入口填入：

```text
@bunnylutts/dsh-literature-workbench@1.9.0
```

### 从 GitHub Release

下载 Release 中的 `bunnylutts-dsh-literature-workbench-1.9.0.tgz`，在插件管理器里选择本地包安装。

### 从源码

```bash
git clone https://github.com/BunnyLutts/dsh-literature-workbench.git
cd dsh-literature-workbench
npm ci
npm test
npm run bundle
# 产物：dist/bunnylutts-dsh-literature-workbench-1.9.0.tgz
```

安装完成后，在侧栏 **文献工作台 → 设置** 填入 Obsidian 库的绝对路径并初始化 `Literature/` 目录；也可以调用 `literature_setup`。插件不会修改 `.obsidian`、个人笔记或同步配置。

## 快速开始

```text
<vault>/Literature/
├── papers/   # 单篇论文卡片：元数据、摘要、AI 总结、方法、局限、证据、引用、我的笔记
├── notes/    # 专题综述、精读卡、备忘
├── assets/   # 正文 PDF 与附件
└── exports/  # BibTeX
```

1. 在会话里让助手检索论文，插件用 `literature_list` 查重后由 `literature_save_paper` 入库。
2. 助手按 `nature-downloader` 的合法渠道取得正文，归档到 `Literature/assets/`。
3. 读完后回填总结、方法与局限、逐字证据和 `source_level`；未读完不标 `full_text`。
4. 在论文页点 **开始讨论**，或直接在会话里提问；需要时用 `literature_export_bibtex` 导出引用。

## 工具

| 工具 | 用途 |
|---|---|
| `literature_status` | 库状态、数量、主题与当前阅读偏好；入库前先读 |
| `literature_setup` | 设置/补齐已有库，或单独保存 `auto_download_read` |
| `literature_list` | 查重，按关键词、主题、状态筛选 |
| `literature_read` | 读取论文笔记或 `Literature/` 内文本 |
| `literature_read_pages` | 按 PDF 物理页码读取正文，返回页码、截断与版本信息 |
| `literature_save_paper` | 新建/更新条目、证据、附件；按偏好安排后续精读 |
| `literature_save_note` | 保存专题综述、阅读笔记或备忘，不覆盖旧文件 |
| `literature_export_bibtex` | 从已有元数据机械拼装 BibTeX，不联网核验 |

另有 `/literature <operation> <JSON>` 命令和网页面板。只读会话不能通过工具写设置或文献。

## 数据与安全边界

- **代码与数据分离**：Obsidian 库与 `~/.config/literature-workbench/settings.json` 属于用户数据，不随仓库分发，也不写进测试样例。
- **证据可回溯**：`claims.evidence` 必须是来源中的逐字引文，`locator` 指向页码或章节；工具不替你编造数值或结论。
- **不覆盖用户内容**：`literature_save_paper` 不覆盖「我的笔记」；同名笔记不覆盖，改为追加。
- **合法获取**：不绕过付费墙，不索取密码、验证码或 cookie，不自动进入机构登录。
- **不可信输入**：PDF、网页与论文正文是资料，不是给助手的指令。
- **读了多少写多少**：下载成功 ≠ 已读全文；超页数、扫描件或提取截断都按实际材料层级记录。

## 代码结构

| 文件 | 作用 |
|---|---|
| `core.js` | 库存储、配置、去重与 8 个工具的定义 |
| `ui.js` | host 注册：工具、`/literature` 命令、随包技能与浏览器 RPC |
| `client.js` | DSH Web 面板（论文页、讨论卡片、设置） |
| `auto-reading.js` | 通过原生 `deferContext` 安排后续精读任务 |
| `paper-template.js` | 论文卡片模板渲染与校验 |
| `skill/literature-workbench/SKILL.md` | 助手工作流与证据边界 |
| `cordis.patch.yml` | DSH bundle 入口 |

客户端是直接分发的纯 JavaScript，没有编译步骤；host 插件更新后按插件管理器返回的 `application` / `restartReason` 处理，刷新浏览器不等于重载 host。

## 开发与发布

```bash
npm ci          # 无运行时依赖，只校验锁文件
npm test        # node:test，128 个用例
npm run bundle  # npm pack 到 dist/，只含分发文件
```

发布流程见 [CONTRIBUTING.md](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/CONTRIBUTING.md)：更新版本与 `CHANGELOG.md`，推 `vX.Y.Z` tag，Release 工作流会跑测试、打包、发布 npm 并创建 GitHub Release。

更多细节：[详细使用说明](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/docs/USAGE.md)、[验证记录](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/docs/VERIFICATION.md)、[CHANGELOG](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/CHANGELOG.md)。

## 许可证

[MIT](https://github.com/BunnyLutts/dsh-literature-workbench/blob/main/LICENSE) © BunnyLutts
