# newSSE — 软工集市前端

软工集市（[ssemarket.cn/new](https://ssemarket.cn/new/)）主站 SPA：帖子、分区、商城、音乐、私信、AI 解读等。

## 技术栈

Vue 3 + TypeScript + Vite + UnoCSS + vue-router（history 模式）。
音乐播放 Howler.js（HTML5 流式，支持 Range 拖动）；富文本用 markdown-it 渲染。

## 分支

| 分支 | 用途 |
|---|---|
| `master` | 主站前端主线 |
| `feat/admin-console-20261211` | Nova 管理台与新版界面开发 |
| `feat/*` / `fix/*` | 功能与修复分支 |

## 本地开发

```bash
pnpm install
pnpm dev          # 默认直连线上 API（见 .env.development）
pnpm type-check
pnpm test
pnpm lint
```

## 环境变量

| 变量 | 说明 |
|---|---|
| `VITE_API_BASE_URL` | 后端 API 前缀；开发默认 `https://ssemarket.cn/api`，生产构建用 `/api` 同源 |
| `VITE_OPSAGENT_BASE_URL` | 运维代理地址（可选） |
| `VITE_ASSIST_ENABLED` | 发帖 AI 应答开关 |
| `VITE_DIGEST_PREF_ENABLED` | 摘要偏好开关 |

以上都是公开的前端配置，不包含密钥。

## 构建与发布

```bash
pnpm build        # vue-tsc + vite build，产物在 dist/
```

CI 在 push / PR 时执行类型检查、测试和 release 构建，并上传构建产物；发布由维护者执行。

## 目录

```
src/
  api/          各域接口封装
  components/   业务组件（music/ 为音乐播放）
  composables/  组合式逻辑
  config/       灰度等配置
  layouts/      布局（Default/Auth/Shop）
  router/       路由
  store/        状态（userStore/musicStore/noticeStore）
  views/        页面
```

## 帖子内嵌音乐约定

正文里独占一行的 `::music <id>::` 会渲染为可点播卡片（`MarkdownContainer.vue` 预处理 + 水合）；发帖编辑器工具栏「插入音乐」自动生成。

## 相关仓库

- 后端：[SysuMirror/SSEMarket-Server](https://github.com/SysuMirror/SSEMarket-Server)
- 站点：[ssemarket.cn](https://ssemarket.cn)
