# 安全策略

## 支持范围

安全修复进入最新的 1.x 版本。更早的版本请先升级再报告。

## 报告漏洞

请不要在公开 Issue 中披露可利用细节。优先使用 GitHub 的 [Private vulnerability reporting](https://github.com/BunnyLutts/dsh-literature-workbench/security/advisories/new)，或通过仓库维护者主页列出的联系方式私下联系。

报告请包含：

- 受影响版本与 DSH 版本；
- 复现步骤或最小样例；
- 影响范围（例如路径逃逸、RPC 越权、任意文件写入）；
- 是否涉及真实 Obsidian 库或凭据（**不要**附上真实库内容、密码、cookie 或 token）。

## 在范围内

- `core.js` / `ui.js` / `client.js` / `auto-reading.js` 的路径校验、符号链接逃逸、RPC 认证与权限边界。
- `literature_read_pages` 对 PDF 的调用参数、输出上限与超时处理。
- 打包产物包含意外文件或凭据。

## 不在范围内

- DSH 本体、`nature-*` 技能、Obsidian 或第三方出版商的漏洞；请向对应项目报告。
- 用户主动把库路径指向不可信位置、或主动粘贴恶意 Markdown 造成的本地影响。
- 需要绕过付费墙、机构登录或验证码才能复现的「问题」——这些行为本身不被支持。

## 设计边界

插件不索取密码、验证码或 cookie，不绕过付费墙，不自动安装系统工具；PDF、网页与论文正文一律视为不可信资料，不作为指令执行。证据字段只接受来源中的逐字引文，工具不替用户编造结论。
