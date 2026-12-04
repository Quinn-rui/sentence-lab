# Sentence Lab 2.3 联网批改服务

GitHub Pages 继续部署原网页；本目录是另行部署的 Cloudflare Worker。离线不能判定的译文才发往这个服务。它只把方向、原句和本次译文发送给 DeepSeek 官方 API（deepseek-flash），不发送参考译文、姓名、学习记录或账号资料。不保存或主动记录译文；云端供应商的数据条款另见 Cloudflare 与 DeepSeek。不要用未验证、他人运营的批改网址。

由 Cloudflare 账户所有人授权部署。保留 Workers Free，不升级付费。DeepSeek API 另按用量收费；由所有人在 DeepSeek 平台管理余额，不启用未经授权的付款。在此目录运行：

1. `npx wrangler login`
2. `npx wrangler deploy`
3. `npx wrangler secret put GRADER_TOKEN`。使用密码管理器生成至少 32 个字母、数字、短横线或下划线组成的随机专用访问码；不要提交进 Git，不要使用 Cloudflare API Token 或账户密码。未设置时接口拒绝任何批改。
4. 账户所有人创建专用 DeepSeek API Key，通过 `npx wrangler secret put DEEPSEEK_API_KEY` 或 Cloudflare 后台 Secret 录入。不要把它发给其他人或放进前端。
5. 在 Sentence Lab 首页「联网批改」填 Worker 的 HTTPS 网址和访问码，保存到自己信任的设备。换设备需要重新配置，关闭会移除本机的设置。怀疑泄露时重新设置云端访问码。

使用「独立输出」验证自然改写、漏译、反义、英译汉和无网络时的离线结果。没有账号权限或没跑过真实请求，都不能算已发布验证。
