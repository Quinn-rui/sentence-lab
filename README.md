# Sentence Lab 2.0

面向手机的六级中译英练习 PWA，内置 25 条中英文例句和原词块笔记，分为新能源、智能制造、农业、医疗养老和文化旅游五个主题。

## 本地运行

需要 Node.js 24 或更新版本。

```sh
npm ci
npm run dev
```

打开终端显示的地址，路径为 `/sentence-lab/`。检查生产版本和离线缓存时使用下列命令，并访问终端显示的预览地址。

```sh
npm test
npm run build
npm run preview
```

## 练习与排程

- 在「练习」选择主题。新句和到期卡都可练习，到期卡优先。「仅到期」只显示已学习且到期的卡。
- 写出译文，可展开词块提示，再查看参考答案或朗读。翻译允许多种表达，系统显示参考答案并由学习者自行评分。
- 「重来」表示忘记或有关键错误。「困难」表示成功回忆但很吃力。「良好」表示基本顺利回忆。「轻松」表示立刻完整回忆。
- 使用 [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 的 FSRS-7 DefaultScheduler，目标保留率 90%，学习步骤 1 和 10 分钟，重新学习步骤 10 分钟。仅在用户提交评分时更新卡片和复习日志。再次出现的时间以 FSRS 返回的实际到期时间为准。
- 句库的错题筛选显示曾评为「重来」的卡。编辑主题或笔记会保留排程，修改中英文正文会开始一张新卡并清除原复习历史。

## 保存和安装

句库、评分和复习排程保存在当前浏览器的 IndexedDB。「数据」可导出 JSON，或在校验并确认后完整恢复。恢复会覆盖当前句库和记录。浏览器清除网站数据前可以先导出一份。

GitHub Pages 启用后，在 iPhone 的 Safari 打开页面，选择「分享」→「添加到主屏幕」。首次联网加载完成后，已缓存的页面可离线打开，朗读可用性取决于系统英文语音。

## GitHub Pages

1. 在仓库打开 **Settings → Pages**，将 **Build and deployment → Source** 设为 **GitHub Actions**。
2. 推送到 `main`，或在 **Actions → Deploy Sentence Lab to Pages → Run workflow** 手动运行。首次推送时若还未设置来源，可设置后手动运行。
3. 工作流安装依赖、运行测试、构建并上传 `dist`。部署成功后，地址为 [https://quinn-rui.github.io/sentence-lab/](https://quinn-rui.github.io/sentence-lab/)。

Vite 和 PWA 的服务范围使用 `/sentence-lab/`。如果仓库改名，应同步更新 Vite 的 `base` 和 service worker 导航回退路径。

[GitHub Pages 自定义工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

