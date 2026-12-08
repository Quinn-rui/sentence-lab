# Sentence Lab 2.2

面向手机的渐进式句子学习 PWA，内置 61 条六级中译英及考研英译汉练习，另含 38 条「六级作文｜开头与结尾」练习。作文练习可在「六级 → 句库」或「学习新句」按主题筛选。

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

## 学习、复习与错题

- 「学习新句」每组最多 5 句，交替做初识朗读、词块与句式、词义识别、关键词填空、词块重组、独立输出。熟悉的句子可跳到输出，出错会回到有更多提示的阶段。有些句子附换情境练习，不计入排程。
- 只有独立完成译文、对照后确认答出，才用「良好」加入 FSRS；任何阅读、选择、填空或排序都不改卡片排程。
- 「智能复习」只显示到期卡。六级看中文写英文，考研看英文写中文。允许不同译法，通过参考译文自评。
- 使用 [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 的 FSRS-7 DefaultScheduler，目标保留率 90%，学习步骤 1 和 10 分钟，重新学习 10 分钟。复习仅在提交评分后更新卡片和日志。
- 「词块错题」按词义、拼写或语序练习曾卡住的内容，通过无提示练习后移出待补清单，不改 FSRS 排程。
- 编辑主题或笔记保留记录；修改中英文正文会为该句开始新卡。

## 译文反馈与音效

- 「检查译文」可自动认可参考译文、每条内置句子的备选译法、部分安全替换，以及你亲自确认过的译法。它不是通用 AI 批改；无法确认的表达不判错，部分常见语法、搭配和漏译会给核对提示。
- 「看看还能怎么说」提供备选译法；六级题可单独听句中搭配。填空仅接受语法适配的少量同义词，词块重组仍练习原句语序。
- 输入的译文仅在本机处理。确认无误后可选择保存自己的译法，之后可以在句库编辑；备份包含这些译法。
- 顶部「音效」控制按钮和答题反馈音，关闭不影响句子朗读。状态保存在当前浏览器。

## 保存和安装

句库、评分、词块错题和复习排程保存在当前浏览器的 IndexedDB。V2.2 保留原数据库和网址，兼容 V2.0、V2.1 导出的 JSON 备份。「数据」可导出 JSON，或在校验并确认后完整恢复。恢复会覆盖当前句库和记录。浏览器清除网站数据前可以先导出一份。

GitHub Pages 启用后，在 iPhone 的 Safari 打开页面，选择「分享」→「添加到主屏幕」。首次联网加载完成后，已缓存的页面可离线打开，朗读可用性取决于系统英文语音。

## GitHub Pages

1. 在仓库打开 **Settings → Pages**，将 **Build and deployment → Source** 设为 **GitHub Actions**。
2. 推送到 `main`，或在 **Actions → Deploy Sentence Lab to Pages → Run workflow** 手动运行。首次推送时若还未设置来源，可设置后手动运行。
3. 工作流安装依赖、运行测试、构建并上传 `dist`。部署成功后，地址为 [https://quinn-rui.github.io/sentence-lab/](https://quinn-rui.github.io/sentence-lab/)。

Vite 和 PWA 的服务范围使用 `/sentence-lab/`。如果仓库改名，应同步更新 Vite 的 `base` 和 service worker 导航回退路径。

[GitHub Pages 自定义工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 快速体验 2.2

在「智能制造与科技创新」中找到科技创新例句，输入 `Technological innovation is a key driver of industrial upgrading and high-quality economic growth.`，点击「检查译文」，应显示「可以，这也是一种正确译法」。

### AI 教练（2.4）
沿用首页的联网批改配置。支持按主题／目标句型生成单句，提交译文后一次请求同时返回批改与同结构变式；也可生成整篇作文和段落翻译，或粘贴自己的题目。长题可选用最近三个练过的句型。草稿和最近八次批改按题型保存在本机，不进入 FSRS 或句库备份。
手写照片在浏览器压缩并预览，仅在用户点击发送后提交给 DeepSeek Flash 转写。确认／修改转写结果后再批改，不保存原图。应用仅传当次需要的数据，不发送全部复习记录；不调用搜索和外部图像链接。
Cloudflare 仍使用相同 Secrets、Pages origin 和 Worker，`/coach` 与 `/grade` 共用每日 100 次的调用保护，按北京时间零点重置。HTTP 不自动重试，每次动作最多一个模型请求。
