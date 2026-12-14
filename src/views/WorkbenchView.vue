<script setup lang="ts">
import { addCollection, Icon } from '@iconify/vue'
import { onMounted, ref } from 'vue'
import { requestFunc } from '@/api/req'

/* ============================================================
 * 图标离线注册（根因修复）
 * `@iconify/vue` 默认在运行时向 api.iconify.design（及备用源）发起
 * 网络请求拉取图标数据；目标网络环境下该域名可能被拦截或长时间超时，
 * 导致图标位呈现空白浅色块（验收实测的破图级缺陷）。
 * 这里把工作台用到的少量 tabler 图标数据内置注册，零网络依赖、
 * 永不空白；未内置的图标（如接口下发的未知应用图标）仍走运行时加载。
 * 数据取自 @iconify-json/tabler@1.2.42（tabler 官方线性图标集）。
 * ============================================================ */
addCollection({
  prefix: 'tabler',
  width: 24,
  height: 24,
  icons: {
    'trophy': {
      body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 21h8m-4-4v4M7 4h10m0 0v8a5 5 0 0 1-10 0V4M3 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0m14 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0"/>',
    },
    'file-cv': {
      body: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2"/><path d="M11 12.5a1.5 1.5 0 0 0-3 0v3a1.5 1.5 0 0 0 3 0m2-4.5l1.5 6l1.5-6"/></g>',
    },
    'book-2': {
      body: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M19 4v16H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M19 16H7a2 2 0 0 0-2 2M9 8h6"/></g>',
    },
    'school': {
      body: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M22 9L12 5L2 9l10 4zv6"/><path d="M6 10.6V16a6 3 0 0 0 12 0v-5.4"/></g>',
    },
    'database': {
      body: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4 6a8 3 0 1 0 16 0A8 3 0 1 0 4 6"/><path d="M4 6v6a8 3 0 0 0 16 0V6"/><path d="M4 12v6a8 3 0 0 0 16 0v-6"/></g>',
    },
    'code': {
      body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m7 8l-4 4l4 4m10-8l4 4l-4 4M14 4l-4 16"/>',
    },
    'user-search': {
      body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0-8 0M6 21v-2a4 4 0 0 1 4-4h1.5m3.5 3a3 3 0 1 0 6 0a3 3 0 1 0-6 0m5.2 2.2L22 22"/>',
    },
    'apps': {
      body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm0 10a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zm0-8h6m-3-3v6"/>',
    },
    'mood-empty': {
      body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0m6-2h.01M15 10h.01M9 15h6"/>',
    },
  },
})

/**
 * 图标映射表：每个入口写死对应的 tabler 图标名（已在上表离线注册）；
 * 接口下发的 icon 字段仅作未知应用的 fallback，兜底为通用图标
 */
const LABEL_ICONS: Record<string, string> = {
  排行榜: 'tabler:trophy',
  简历: 'tabler:file-cv',
  iWiki: 'tabler:book-2',
  学人汇: 'tabler:school',
  数据库: 'tabler:database',
  开发者平台: 'tabler:code',
  集市招聘: 'tabler:user-search',
}

/** 未知入口的兜底图标（离线注册，保证不空白） */
const GENERIC_ICON = 'tabler:apps'

/** 已知入口的一句话描述；接口下发的新应用不配描述 */
const LABEL_DESCS: Record<string, string> = {
  排行榜: '社区内容热榜',
  简历: '创建与管理简历',
  iWiki: '集市知识库',
  学人汇: '学界资源导航',
  数据库: '在线数据查询',
  开发者平台: '开放接口与文档',
  集市招聘: '岗位浏览与投递',
}

/** 按入口名解析图标：映射表优先，接口字段 fallback，最后兜底通用图标 */
function resolveIcon(label: string, fallback?: string) {
  return LABEL_ICONS[label] || fallback || GENERIC_ICON
}

/** 网格入口卡：仅收纳侧栏没有的独有入口；link 为外链 */
interface CommonEntry {
  key: string
  label: string
  icon?: string
  to?: string
  href?: string
  colorBg?: string
  colorFg?: string
}

/** 内置独有入口：始终展示，不依赖接口 */
const fallbackEntries: CommonEntry[] = [
  { key: 'ranking', label: '排行榜', to: '/ranking' },
  { key: 'resume', label: '简历', to: '/resume' },
  { key: 'iwiki', label: 'iWiki', href: 'https://ssemarket.cn/iwiki/' },
  { key: 'xuerenhui', label: '学人汇', href: 'https://scholarhub.top/' },
]

/** 与左侧栏导航重复的入口：弱化为页头下方的文字快捷链，不占网格 */
interface QuickLink {
  label: string
  to: string
}

const quickLinks: QuickLink[] = [
  { label: '小秋', to: '/smart-xiaoqiu' },
  { label: '分区广场', to: '/partitions' },
  { label: '课程专区', to: '/course' },
  { label: '打分', to: '/rating' },
  { label: '商城', to: '/shop' },
  { label: '音乐', to: '/music' },
]

const gridEntries = ref<CommonEntry[]>(fallbackEntries)

/** 接口返回的工作台应用 */
interface WorkbenchAppItem {
  appID: number
  name: string
  icon: string
  targetType: 'route' | 'link'
  target: string
  colorBg?: string
  colorFg?: string
}

async function loadWorkbenchApps() {
  try {
    const res = await requestFunc('/auth/workbench/apps', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    }, false)
    if (!res || !res.ok)
      return
    const list = (await res.json()) as WorkbenchAppItem[]
    if (!Array.isArray(list) || list.length === 0)
      return
    // 内置项与快捷链始终在前，接口返回的独有应用追加在后（按 name 去重）
    const knownLabels = [...fallbackEntries, ...quickLinks].map(e => e.label)
    const dynamic = list
      .filter(app => !knownLabels.includes(app.name))
      .map(app => ({
        key: `app-${app.appID}`,
        label: app.name,
        icon: resolveIcon(app.name, app.icon),
        to: app.targetType === 'route' ? app.target : undefined,
        href: app.targetType === 'link' ? app.target : undefined,
        colorBg: app.colorBg || undefined,
        colorFg: app.colorFg || undefined,
      }))
    gridEntries.value = [...fallbackEntries, ...dynamic]
  }
  catch {
    // 静默回退到内置列表
  }
}

onMounted(loadWorkbenchApps)

function entryStyle(entry: CommonEntry) {
  const style: Record<string, string> = {}
  if (entry.colorBg)
    style['--cell-bg'] = entry.colorBg
  if (entry.colorFg)
    style['--cell-fg'] = entry.colorFg
  return style
}
</script>

<template>
  <div class="workbench">
    <header class="workbench__header">
      <h1 class="workbench__title">
        工作台
      </h1>
      <p class="workbench__subtitle">
        集市各平台与工具的入口汇总，后续会扩展更多生态，目前大部分平台还在内测阶段
      </p>
      <!-- 与左侧栏重复的高频入口：弱化为文字快捷链 -->
      <nav class="workbench__quick" aria-label="快捷入口">
        <RouterLink
          v-for="link in quickLinks"
          :key="link.to"
          :to="link.to"
          class="workbench__quick-link"
        >
          {{ link.label }}
        </RouterLink>
      </nav>
    </header>

    <main class="workbench__body">
      <section class="workbench__section">
        <h2 class="workbench__section-title">
          全部入口
        </h2>
        <!-- 空态兜底：接口失败回退内置项后仍无入口时居中提示 -->
        <div v-if="gridEntries.length === 0" class="workbench__empty" role="status">
          <Icon icon="tabler:mood-empty" class="workbench__empty-icon" width="36" height="36" aria-hidden="true" />
          <p class="workbench__empty-text">
            暂无可用入口，请稍后再来看看
          </p>
        </div>
        <div v-else class="workbench__grid">
          <template v-for="entry in gridEntries" :key="entry.key">
            <RouterLink
              v-if="entry.to"
              :to="entry.to"
              class="wb-card"
              :style="entryStyle(entry)"
            >
              <span class="wb-card__icon-wrap">
                <Icon :icon="resolveIcon(entry.label, entry.icon)" class="wb-card__icon" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="wb-card__title">{{ entry.label }}</span>
              <span v-if="LABEL_DESCS[entry.label]" class="wb-card__desc">{{ LABEL_DESCS[entry.label] }}</span>
            </RouterLink>
            <a
              v-else
              :href="entry.href"
              class="wb-card"
              :style="entryStyle(entry)"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="wb-card__icon-wrap">
                <Icon :icon="resolveIcon(entry.label, entry.icon)" class="wb-card__icon" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="wb-card__title">{{ entry.label }}</span>
              <span v-if="LABEL_DESCS[entry.label]" class="wb-card__desc">{{ LABEL_DESCS[entry.label] }}</span>
            </a>
          </template>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped lang="scss">
/* 工作台：页头 + 文字快捷链 + 独有入口卡网格；取色全部走 token，暗色自动适配 */
.workbench {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: 4px 16px calc(28px + env(safe-area-inset-bottom, 0px));
  color: var(--color-text);
}

/* DefaultLayout 的 scoped 规则 .content[data-v]:not(.content--layout-fill) > *
   特异性 (0,3,0) 且样式表顺序靠后，会把子页 max-width 压成 100%；
   这里用重复类提升到 (0,4,0) 把工作台容器收到 900px 居中（.content 为其直接父级） */
.content > .workbench.workbench {
  max-width: 900px;
}

.workbench__header {
  padding: 8px 4px 0;
}

.workbench__title {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.workbench__subtitle {
  margin: 0;
  max-width: 560px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

/* 文字快捷链：小胶囊，弱化呈现（与侧栏重复的入口） */
.workbench__quick {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 0 2px;
}

.workbench__quick-link {
  padding: 5px 13px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.4;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:active {
    transform: scale(0.97);
  }
}

.workbench__section-title {
  margin: 20px 0 12px;
  padding: 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.workbench__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

/* 入口卡：图标 + 标题 + 描述，hover 才浮起；图标用主色浅底圆角容器 */
.wb-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  box-sizing: border-box;
  padding: 16px 16px 14px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    color: inherit;
    transform: translateY(-1px);
    box-shadow: var(--color-card-hover-shadow);
  }

  &:active {
    transform: scale(0.97);
  }
}

.wb-card__icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-bottom: 6px;
  border-radius: var(--radius-lg);
  /* 默认主色浅底；接口下发 colorBg/colorFg 时经内联变量覆盖 */
  background: var(--cell-bg, var(--accent-soft));
  transition: background 0.15s ease;
}

.wb-card__icon {
  flex-shrink: 0;
  color: var(--cell-fg, var(--accent));
}

.wb-card__title {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-text);
}

.wb-card__desc {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

/* 空态：居中图标 + 一句话提示 */
.workbench__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 56px 0 64px;
  color: var(--color-text-muted);
}

.workbench__empty-icon {
  color: var(--color-text-muted);
}

.workbench__empty-text {
  margin: 0;
  font-size: 14px;
  color: var(--color-text-secondary);
}

/* 触屏：快捷入口加高到 40px */
@media screen and (max-width: 768px) {
  .workbench__quick-link {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
  }
}

/* PC：4 列，配合 900px 容器保持留白 */
@media screen and (min-width: 769px) {
  .workbench__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
  }
}
</style>
