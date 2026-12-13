# Feedback API

Neon Function slug: `feedbackapi` (slug 不可包含连字符)。

## 环境变量

- `DATABASE_URL`：Neon Function 会自动注入，不要手动提交。
- `ADMIN_TOKEN`：至少 32 字节随机管理员密钥，只能通过 Neon Function secret/environment 设置。
- `ALLOWED_ORIGIN`：正式上线时设置为前端网站完整 origin，例如 `https://feedback.example.com`。

## Routes

- `GET /health`：健康检查
- `POST /api/feedback`：提交昵称和文字描述，返回一次性查询凭证
- `GET /api/feedback/:ticket`：凭证持有人查看自己的留言和管理员回复
- `GET /api/admin/feedback`：Bearer 管理员密钥，列出最近 100 条
- `POST /api/admin/reply`：Bearer 管理员密钥，JSON `{ "message_id": "...", "body": "..." }`

## 重要限制

此初始 API 版本只处理文字留言和管理员文字回复。图片上传/私有下载、持久化速率限制、验证码/反滥用保护尚未接入；前端当前的图片选择仅为预览，不能当作图片已上传。正式开放前必须完成这些功能和端到端测试。