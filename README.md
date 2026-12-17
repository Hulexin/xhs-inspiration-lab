# 小红书灵感实验室

**收藏灵感，形成观点，创作值得发布的内容。**

[立即体验 Demo](https://lifeas.work/xhslab/) · [安装 Chrome / Edge 插件](https://lifeas.work/xhslab/extension/) · [使用指南](docs/usage.md) · [English](README.en.md)

面向独立创作者和多账号运营者的本地优先写作工具。打开网页就能用，无需注册或配置 AI。第一次访问可以选择「体验示例」，用独立的示例品牌走一遍创作流程。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark.png">
  <img alt="灵感墙示例品牌与图文收藏" src="docs/screenshots/day.png">
</picture>

[查看浅色界面](docs/screenshots/day.png) · [查看深色界面](docs/screenshots/dark.png)

## 从一篇收藏开始

1. **灵感墙**　粘贴链接、上传图文，或用插件收藏当前打开的笔记。写下值得参考的地方、不同看法和真实经历。支持按互动数据排序及批量导出。
2. **内容库**　选一篇或多篇灵感开始创作，左侧翻看参考图片，右侧写自己的观点和正文。自动保存草稿和历史版本。需要 AI 时可自主复制资料给外部助手。
3. **图文风格库**　下载带有设计规范和可编辑 HTML 示例的风格包，改字、导出 PNG，再把图片添加回稿件。
4. **发布排期**　将写好的内容设为待发布，在日历中选择日期或拖动安排。手动发布后填写作品链接和实际时间。
5. **数据复盘**　用插件、CSV、粘贴表格或手动录入记录表现，比较不同时间的快照，积累可复用的写作经验。

## 数据由你保管

每个品牌独立管理灵感、稿件和复盘。业务数据保存在当前浏览器的 IndexedDB，支持离线使用。本站没有业务数据服务器，不要求提供小红书密码。插件按你的操作读取当前页面和图片，能获取的字段取决于页面实际显示的内容。静态网站仅凭链接可能无法读取完整图文。

**换浏览器、换域名或清除网站数据前，请先导出完整备份并确认文件已保存。** 无痕窗口关闭后可能丢失数据。备份可能包含私人笔记和分享链接，请勿上传到公开 Issue。不同品牌共用同一浏览器资料库，不构成访问权限隔离。

## 本地运行

使用 Node.js 22.16+ 和 npm。

```sh
git clone https://github.com/Hulexin/xhs-inspiration-lab.git
cd xhs-inspiration-lab
npm ci
npm run dev
```

打开 [本地实验室](http://127.0.0.1:3290/)。本地插件请从本地站点下载，或在浏览器扩展管理页加载 `extension/`。线上 Demo 的插件仅连接 Demo。

## 自行部署

默认执行 `npm run build:pages` 会生成面向 Demo 的静态站和插件。自建站请先设置环境变量 `XHS_LAB_URL` 为实际 HTTPS 地址，包含部署子路径。

```sh
XHS_LAB_URL=https://example.org/lab/ npm run build:pages
```

PowerShell 可先执行 `$env:XHS_LAB_URL = 'https://example.org/lab/'`，再运行 `npm run build:pages`。将 `pages/public/xhslab/` **里面的文件**上传到目标路径。让用户从自己的站点重新下载插件。请勿向公网暴露 Vite 开发或预览服务。

## 参与开发

项目使用 React、TypeScript、Vite 和 Dexie。欢迎提交问题、改进采集兼容性或贡献可分发的原创风格。详见[贡献指南](CONTRIBUTING.md)。

本项目独立开发和维护，与小红书官方无隶属关系。请尊重原作者权益，仅使用有权使用的素材。

代码使用 [MIT](LICENSE) 许可。部分解析逻辑保留[原始许可](THIRD-PARTY-MEDIA-DESK-LICENSE)。示例照片来自 [Unsplash](https://unsplash.com/license)，文件名对应原始图片标识。第三方素材及品牌标识不包含在代码授权内。
