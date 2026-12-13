# 尤湖沿 · Cloudflare 原生反馈平台
- 前端/API：Cloudflare Pages Advanced Mode Worker
- 数据库：Cloudflare D1（绑定名 `DB`）
- 私有截图：Cloudflare R2（绑定名 `UPLOADS`）
- 管理员 Secrets：`ADMIN_EMAIL`、`ADMIN_PASSWORD`、`SESSION_SECRET`
- 不依赖 Neon、第三方 Auth 或外部 API。

## 部署设置
1. Pages 连接本仓库 `cloudflare-native` 分支。
2. Framework preset 选 None；Build command 留空；Build output directory 填 `.`。
3. Settings → Functions → D1 database bindings：变量名 `DB`，绑定新建 D1 数据库。
4. 添加 R2 bucket binding：变量名 `UPLOADS`，绑定新建的私有 R2 bucket。
5. 添加 Secrets：`ADMIN_EMAIL=89181207@aliyun.com`；`ADMIN_PASSWORD` 为自己设置的强密码；`SESSION_SECRET` 为至少 32 字节随机字符串。
6. 在 D1 Console 执行 `migrations/0001_init.sql`，再导入旧留言数据（数据 SQL 单独给出，不放入公开仓库）。

## API
- POST /api/feedback（multipart：nickname、message、images）
- GET /api/feedback/:ticket
- GET /api/attachment/:id?ticket=...
- POST /api/admin/login；POST /api/admin/logout；GET /api/admin/session
- GET /api/admin/feedback；POST /api/admin/reply

图片最多 4 张，JPG/PNG/WEBP，每张不超过 8MB。访客只能用自己的查询凭证查看留言和图片。管理员会话使用 HttpOnly、Secure、SameSite=Strict Cookie。
