# 尤湖沿 · 在线反馈

独立、手机优先的私密反馈入口。访客无需注册：填写昵称和问题描述，可附 4 张图片；提交后获得一次性查询凭证。只有管理员能查看全部留言并回复，普通访客不能浏览他人留言。

## 当前服务架构

- 前端：纯 HTML/CSS/JavaScript，GitHub Pages 工作流已加入。
- API：Neon Functions（Node.js 24）+ PostgreSQL。
- 图片：Neon Object Storage 私有桶 `feedback-uploads`，上传和查看使用短时签名 URL。
- 管理端：`/admin.html`，输入管理员密钥后查看留言、回复。
- API 地址：`https://br-dawn-frost-bes3y64p-feedbackapi.compute.c-9.us-east-2.aws.neon.tech`
- 预留 API 自定义域名：`api.feedback.youhuyangroup.kk5.uk`（需要 DNS CNAME 指向 `fn-custom-domains.us-east-2.aws.neon.tech`）。

## 发布前端

1. GitHub 仓库 Settings → Pages。
2. Build and deployment 的 Source 选择 **GitHub Actions**。
3. 等待 Actions 中 Deploy feedback site to GitHub Pages 工作流成功。
4. 默认地址为 `https://huqingci1234.github.io/youhuyan-feedback/`。
5. 自定义域名 `feedback.youhuyangroup.kk5.uk` 需要单独配置 DNS，确认生效后再在 Pages 设置中填写。

## 管理员

打开网站的 `/admin.html`，输入管理员密钥。密钥只保存在服务端环境变量，不在前端代码中。不要把密钥提交到 GitHub。

## API

- `GET /health`：健康检查
- `POST /api/feedback`：提交昵称、问题描述和附件元数据，返回一次性查询凭证及图片上传签名 URL
- `GET /api/feedback/:ticket`：凭证持有人查看自己的留言、图片和管理员回复
- `GET /api/admin/feedback`：Bearer 管理员密钥，列出最近 100 条
- `POST /api/admin/reply`：Bearer 管理员密钥，JSON `{ "message_id": "...", "body": "..." }`

## 图片限制

最多 4 张 JPG/PNG/WEBP，每张不超过 8MB。私有桶不开放匿名读取；用户查询时服务端验证凭证后签发 5 分钟下载链接。

## 隐私与安全说明

- 查询凭证只在提交成功时展示；服务端只保存凭证 SHA-256 哈希。
- 管理员接口使用 Bearer Token。
- 附件私有存储，下载需由服务端验证查询凭证后签发短时 URL。
- 不要将数据库连接串、管理员密钥或对象存储凭据提交到 Git。
- 当前仍需进行真实公网端到端测试，并补充速率限制/反滥用保护后，才适合大范围公开推广。

## 当前进度

API 已部署，数据库表和私有图片桶已核对，图片签名上传接口与管理员页面已加入代码。GitHub Pages 还需在仓库 Settings → Pages 中选择 GitHub Actions，并完成首次发布验证。