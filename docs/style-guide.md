# 软工集市 · 前端样式指南（v2 瀑布流信息流版）

> 本指南约束全站 UI 重构的视觉语言。所有页面/组件改造必须遵守。
> 硬性要求：**只消费 `src/assets/mode.css` 的 CSS 变量取色，禁止在 scoped 样式里写死颜色值**（装饰性半透明黑/白除外，如遮罩 rgba(0,0,0,.4)）。代码、注释、文案中**不得出现任何参考产品名**。

## 1. 设计原则

1. **轻卡片**：白底、大圆角、静置近无影，hover 才浮起；内容直接浮在页面上，少边框少分割线。
2. **克制的颜色**：藏青/品牌蓝主色承担结构与主操作；红色只给互动与提醒（点赞、未读、发布按钮）；正文里保持大量中性灰。
3. **内容优先**：信息流里图是主角；标题 2 行截断；元信息弱化为 12px 灰。
4. **双端同构**：同一套 token，PC 左侧栏 + 顶部搜索；移动端底部 5 Tab + 顶部简化条。

## 2. Token（src/assets/mode.css，全部已有，直接消费）

| 用途 | 变量 | 亮色值 | 备注 |
|---|---|---|---|
| 页面底 | `--color-bg` | `#f8f8f9` | 暗色 `#111111` |
| 卡片底 | `--color-card` | `#fff` | 暗色 `#1f1f1f` |
| 主文字 | `--color-text` | `#262626` | 暗色 `#e8e8e8` |
| 次要/弱化 | `--color-text-secondary` / `--color-text-muted` | `#666` / `#9c9c9c` | 元信息、提示用 |
| 主色 | `--accent` / `--accent-hover` / `--accent-soft` | `#1d7bfa` / `#0f6ae0` / 蓝 8% 底 | 链接、选中态、主按钮 |
| 点缀红 | `--color-like` / `--color-like-soft` | `#ff2442` | 点赞、未读（`--color-unread-*` 同源） |
| 发布按钮 | `--color-to-post-bg` / `--color-to-post` | 红/白 | 全站唯一常驻红色大按钮 |
| 边框/分割 | `--color-border` / `--color-hr` | 黑 7% | 极淡，能不用就不用 |
| 标签底 | `--color-tag-bg` / `--color-tag-text` | `#f4f4f5` / `#3b3b3b` | pill、搜索框底 |
| 骨架/占位 | `--color-skeleton` | `#f1f1f2` | 图片加载占位 |
| 圆角 | `--radius-sm/md/lg/xl/full` | 6/10/12/16/full | 卡片一律 lg(12)，弹层 xl(16)，按钮/胶囊 full |
| 阴影 | `--color-card-shadow` / `--color-card-hover-shadow` / `--shadow-float` | 静置近无影 | hover 才用 hover 影 |
| 导航 | `--color-nav-bg` | 白 92% | 顶栏/悬浮层毛玻璃底 |

## 3. 布局骨架

- **PC（>768px）**：`DefaultLayout` = 顶部 `PcTopBar`（56px，品牌+居中搜索+消息/主题/头像）+ 左侧 `PcSidebar`（240px 固定：红色发布按钮、导航项胶囊高亮 `--accent-soft`+`--accent`、底部用户卡/设置/深色模式）。内容区 `margin-left: 240px`。
- **移动（≤768px）**：`MobileHeader` + `BottomNavbar`（5 Tab，中央发帖红钮），内容全宽。
- 页面容器：`.content` 已带 5% 左右留白并居中子元素；页面根元素自身设 `max-width`（信息流 1480px，表单/详情类 720~840px）。
- 满高页（聊天/发帖/AI）继续用 `meta.layoutFill`，不要破坏。

## 4. 页面模板（各域页面照此组织）

```text
<div class="xxx-page">            <!-- max-width + margin:0 auto -->
  <header class="xxx-page__toolbar">  <!-- 标题(移动端显示) + 频道Tab/筛选 chips -->
    <h1 class="xxx-page__title">标题</h1>
    <div role="group">…chips…</div>
  </header>
  <内容区>
</div>
```

- **频道 Tab / 筛选 chips**（参照 HomeView `.home-page__sort-btn`）：胶囊，默认透明底 + `--color-text-secondary`；hover `--color-hover`；激活 `--color-tag-bg` 底 + `--color-text` + 700 字重。激活色**不用**主色，保持克制。
- **页面标题**：20px/800；PC 端若已有侧栏入口同名则隐藏标题只留 chips。
- **下拉/弹层**：`--color-card` 底 + `--radius-xl` + `--shadow-float` + 1px `--color-border`。

## 5. 卡片

- **信息流卡片**：`PostCard.vue` 的 `note-card`（封面 3:4 圆角 12 + 标题 2 行 + 脚部头像/作者/点赞）。所有 feed 一律走 `PostList`（默认瀑布流；管理视图传 `:is-dense="true"` 或 `layout="list"`）。
- **通用内容卡**（表单块、设置块、详情块）：`--color-card` 底、`--radius-lg`、1px `--color-border`（不要阴影）、内边距 16px；hover 不浮起（只有列表卡才浮起）。
- **文字层级**：标题 15~16px/600；正文 14px/400 `--color-text`；辅助 12~13px `--color-text-secondary`；时间戳 12px `--color-text-muted`。

## 6. 控件

- **按钮**：全局已是胶囊（main.css）。主按钮 = `--accent` 底白字；次要 = `.btn-secondary`；幽灵 = `.btn-ghost`；**发布类**主按钮用 `--color-to-post-bg`（红）。
- **输入框**：`--color-tag-bg` 底、无边框、`--radius-md`；focus 时 `box-shadow: 0 0 0 1.5px var(--accent)` + 底色转 `--color-card`（参照 PcTopBar 搜索框）。
- **标签/徽标**：pill；普通 `--color-tag-bg`；主色系 `--accent-soft`+`--accent`；NEW/未读 `--color-unread-*`。
- **空状态**：居中，`tabler` 图标 36px `--color-text-muted` + 一句话 14px；别用大段说明文。
- **图标**：一律 `@iconify/vue` 的 `tabler:*`（线性风格统一），尺寸 16/20/22；**禁止** icons8 外链图标和 emoji 图标。

## 7. 交互细节

- hover 浮起只给"可点按的列表卡"：`translateY(-1px)` + `--color-card-hover-shadow`；封面图内 `scale(1.04)`（见 note-card）。
- 按压反馈：`transform: scale(0.97)`（全局按钮已带）。
- 过渡统一 0.15s ease（颜色/阴影/背景），封面图 0.4s。
- 骨架屏：图片容器给 `--color-skeleton` 底；列表加载中显示 footer 文案即可。
- 触控目标 ≥ 36×36；底部固定元素避让用 `--layout-bottom-nav-h` / `--music-bar-h`，勿手写魔法数字。

## 8. 暗色模式

- 只依赖 token 自动适配；确需单独处理时用 `body.dark-mode` 前缀（scoped 内可用 `:global(body.dark-mode) .xxx`）。
- 暗色下禁止纯 #000/#fff 大面积出现；底色阶：bg #111 → 卡 #1f1f1f → 浮层 #242424。
- 半透明遮罩亮暗通用：`rgba(0,0,0,.4~.55)`。

## 9. 质量红线（改完自检）

1. scoped 样式无写死颜色（半透明黑白遮罩除外）、无 icons8/COS 外链图标。
2. 组件对外 props/emits/事件语义不变；业务逻辑、接口调用不动。
3. `pnpm type-check` 通过；模板中不留未使用的导入。
4. 移动端 390px 与 PC 1600px 两档无横向溢出、无重叠。
5. 不引入新的全局样式文件；确需共享样式写入现有 scss 或 token。
