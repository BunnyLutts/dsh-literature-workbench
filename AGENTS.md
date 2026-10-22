# 协作约定

1. 先读 `README.md`。这是 DSH 插件仓库；**代码与数据分离**：Obsidian 库与 `~/.config/literature-workbench/settings.json` 属于用户数据，不要提交进仓库，也不要在测试外写入真实库。
2. 保持简单：优先纯 JavaScript、单文件核心、无后台服务、无数据库、无新增依赖。新功能先问“能不能少一个组件”。
3. 修改后跑 `npm test`；打包用 `npm run bundle`。测试使用临时目录，不得依赖本机固定路径。
4. 证据边界不可放松：不编造引文、数值或结论；`claims.evidence` 必须能回到来源；网页面板操作是用户直接操作，工具不伪造审批。
5. 不覆盖用户已有笔记：「我的笔记」节与未知小节必须保留；同名笔记不覆盖，改为追加后缀。
6. 不修改用户库里的个人笔记、`.obsidian` 或同步配置；`literature_setup` 只创建/补齐 `Literature/{papers,notes,assets,exports}`。
7. 0.3.3 的复杂实现保存在 git tag `v0.3.3`，需要时对照，不要把它复制回来。
