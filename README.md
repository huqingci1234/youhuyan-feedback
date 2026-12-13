# 尤湖沿 · 在线反馈

一个独立、手机优先的私密反馈入口。访客无需注册：填写昵称、问题描述，可附图片；提交后获得查询凭证。只有管理员能查看全部留言并回复，普通访客不能浏览他人留言。

## 当前架构

- 前端：纯 HTML/CSS/JavaScript，可部署到 GitHub Pages。
- API：Neon Functions（Node.js 24）+ PostgreSQL。
- 图片：Neon Object Storage 私有桶 `feedback-uploads`，通过短时签名 URL 上传/下载。
- 管理端：独立管理员密钥认证；密钥只能放在服务端环境变量，不能写进前端或公开仓库。

## 本地预览

直接用静态服务器打开项目根目录，例如：

```bash
python -m http.server 8080
```

打开 `http://localhost:8080`。尚未配置 API 时，界面会明确提示服务尚未连接，不会伪造提交成功。

## 部署步骤

1. 将根目录静态文件部署到 GitHub Pages。
2. 在 Neon 项目的默认分支部署 `api/` 中的函数，函数 slug 为 `feedbackapi`。
3. 配置函数环境变量：`ADMIN_TOKEN`（强随机密钥，至少 32 字节）和 `STORAGE_BUCKET=feedback-uploads`。
4. 将部署后的函数 HTTPS 地址填入前端 `config.js` 的 `API_BASE`。
5. 在 GitHub Pages 设置中启用 HTTPS；需要自定义域名时，单独配置反馈子域名 DNS，不要改动主站 CNAME。

## 隐私与安全

- 查询凭证只在提交成功时展示；服务端只保存凭证哈希。
- 管理员接口使用 Bearer Token。
- 附件私有存储，下载需由服务端验证凭证或管理员身份后签发短时 URL。
- 限制文本长度、图片类型和大小；服务端需做速率限制与输入校验。
- 不要将数据库连接串、管理员密钥或对象存储凭据提交到 Git。

## 状态

这是项目初始化版本。前端与 API 源码需要部署并完成端到端测试后，才能对外公布为正式可用服务。