# 参与小红书灵感实验室

先用示例品牌复现问题。请移除真实账号、分享令牌、个人素材和本地路径，不要提交浏览器资料、备份或生产构建。

## 开发与验证

```sh
npm ci
npx playwright-core install chromium
npm run build:pages
npm run preview -- --host 127.0.0.1
```

保持预览服务运行，在另一个终端执行以下检查。

```sh
npm test
node tests/theme.mjs
node tests/gallery.mjs
node tests/recovery.mjs
node tests/extension.mjs
node tests/volumes.mjs
npm audit --audit-level=high
```

- 修改存储时保持已有 IndexedDB 名称和备份标识，添加迁移测试。分卷测试需要额外临时空间。
- 扩展测试使用独立 Chromium 配置与模拟页面。采集功能需由用户主动触发，不要读取登录凭证。
- 新风格在 `src/catalog.json` 中登记，验证封面、内页、HTML 编辑和 PNG 导出。提交前请注明字体和素材来源及授权。
- 提交 PR 时说明用户遇到的问题、解决方式和测试结果。界面调整请附明暗模式和手机宽度截图。

## 线上 Demo 维护

主分支和 PR 会运行自动检查。通过后可下载 xhslab 静态构建。自建站请按 README 配置自己的插件地址。

原仓库的可选同步任务只在主分支检查通过后执行。维护者可在 GitHub Actions Secrets 中配置仅授权目标站点仓库 Contents 写入的细粒度令牌 `LIFEAS_WORK_TOKEN`，再将仓库变量 `SYNC_DEMO` 设为 `true`。此权限覆盖目标仓库，工作流仅同步 `public/xhslab/`。关闭变量即可停止同步。不要向 Fork 或来自 PR 的脚本提供令牌。
