# 贡献指南

感谢你愿意改进文献工作台。这个仓库刻意保持小而直接：纯 JavaScript、单文件核心、无运行时依赖、无后台服务。

## 开发环境

- Node.js >= 22（仅开发与打包需要；插件运行时不需要 Node 包）。
- 一个用于测试的 Obsidian 库或临时目录，**不要**在测试里写入真实库。
- 按页读取 PDF 的测试需要本机 Poppler（`pdftotext`）。

```bash
git clone https://github.com/BunnyLutts/dsh-literature-workbench.git
cd dsh-literature-workbench
npm ci
npm test
npm run bundle
```

`npm test` 使用 `node:test`，全部用例在临时目录中运行；`npm run bundle` 调用 `npm pack`，产物在 `dist/`，只包含 `package.json` 的 `files` 白名单。

## 代码结构

| 文件 | 职责 |
|---|---|
| `core.js` | 库存储、配置、查重、工具定义 |
| `ui.js` | host 注册：工具、命令、随包技能、浏览器 RPC |
| `client.js` | Web 面板：论文页、讨论卡片、设置 |
| `auto-reading.js` | 原生 `deferContext` 后续精读任务 |
| `paper-template.js` | 论文卡片模板渲染与校验 |
| `skill/literature-workbench/SKILL.md` | 助手工作流与边界 |
| `cordis.patch.yml` | DSH bundle 入口 |

## 约定

1. **保持简单**：优先纯 JavaScript、无新增依赖、无数据库、无后台下载服务。新功能先问「能不能少一个组件」。
2. **代码与数据分离**：Obsidian 库、`~/.config/literature-workbench/settings.json` 与测试产物不提交；测试不得依赖本机固定路径。
3. **不覆盖用户内容**：`literature_save_paper` 不写「我的笔记」；同名笔记不覆盖，改为追加；不修改 `.obsidian` 或同步配置。
4. **证据边界**：不编造引文、数值或结论；`claims.evidence` 必须能在来源中逐字找到；下载成功不等于已读全文。
5. **权限与审批**：网页面板操作是用户直接操作，插件不伪造用户身份、不伪造审批、不绕过工具权限。
6. **提交前**跑 `npm test` 与 `git diff --check`；行为变更同步更新 `README.md`、`docs/USAGE.md` 或 `CHANGELOG.md`。

## 提交与 PR

- 一个 PR 聚焦一件事；说明动机、行为变化、验证方式与未验证的边界。
- 不提交 `dist/`、`.tgz`、真实库数据、个人路径或凭据。
- UI 变更请附浅色/深色截图，并说明是否在真实 DSH 环境点击验证。

## 发布

版本号遵循 SemVer。发布由 tag 触发 `.github/workflows/release.yml`：

1. 更新 `package.json` 的 `version` 与 `CHANGELOG.md`，提交。
2. 推 `vX.Y.Z` tag（必须与 `package.json` 版本一致）。
3. 工作流会跑测试、`npm run bundle`、发布 npm、创建 GitHub Release 并附上 `.tgz`。

首次发布前需要在仓库 Secrets 里配置 `NPM_TOKEN`（npm Automation token，具备 `@bunnylutts` scope 的发布权限）。没有该 secret 时工作流会跳过 npm 发布，但仍会创建 GitHub Release。发布使用 `--provenance`，需要仓库保持公开并授予 `id-token: write`。

本地手工发布：

```bash
npm login --registry https://registry.npmjs.org
npm publish --access public
```

`package.json` 的 `publishConfig.registry` 已固定到 npmjs，避免本机镜像源把包发到别处。发布后可在 DSH 插件管理器中用 `@bunnylutts/dsh-literature-workbench@X.Y.Z` 安装，或直接安装 Release 里的 `.tgz`。
