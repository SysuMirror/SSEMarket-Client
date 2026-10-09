<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { onMounted, ref } from 'vue'
import { requestFunc } from '@/api/req'
import { CONTENT_PARTITIONS } from '@/constants/partitions'

/** 常用入口项：前 8 项为内置固定入口，接口返回的动态应用追加其后；link 为外链 */
interface CommonEntry {
  key: string
  label: string
  icon: string
  to?: string
  href?: string
  colorBg?: string
  colorFg?: string
}

/** 内置固定入口：始终展示，不依赖接口 */
const fallbackEntries: CommonEntry[] = [
  { key: 'ranking', label: '排行榜', icon: 'tabler:trophy', to: '/ranking' },
  { key: 'xiaoqiu', label: '小秋', icon: 'tabler:sparkles', to: '/smart-xiaoqiu' },
  { key: 'rating', label: '打分', icon: 'tabler:star', to: '/rating' },
  { key: 'resume', label: '简历', icon: 'tabler:file-cv', to: '/resume' },
  { key: 'shop', label: '商城', icon: 'tabler:shopping-bag', to: '/shop' },
  { key: 'iwiki', label: 'iWiki', icon: 'tabler:book-2', href: 'https://ssemarket.cn/iwiki/' },
  { key: 'course', label: '课程专区', icon: 'tabler:book', to: '/course' },
  { key: 'xuerenhui', label: '学人汇', icon: 'tabler:external-link', href: 'https://scholarhub.top/' },
]

const commonEntries = ref<CommonEntry[]>(fallbackEntries)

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
    // 默认 8 项始终在前，接口返回的动态应用追加在后（按 name 去重）
    const builtin = fallbackEntries.map(e => e.label)
    const dynamic = list
      .filter(app => !builtin.includes(app.name))
      .map(app => ({
        key: `app-${app.appID}`,
        label: app.name,
        icon: app.icon,
        to: app.targetType === 'route' ? app.target : undefined,
        href: app.targetType === 'link' ? app.target : undefined,
        colorBg: app.colorBg || undefined,
        colorFg: app.colorFg || undefined,
      }))
    commonEntries.value = [...fallbackEntries, ...dynamic]
  }
  catch {
    // 静默回退到内置列表
  }
}

onMounted(loadWorkbenchApps)

const partitions = CONTENT_PARTITIONS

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
        后续集市会扩展更多生态，目前大部分平台还在内测阶段
      </p>
    </header>

    <main class="workbench__body">
      <section class="workbench__section">
        <h2 class="workbench__section-title">
          常用
        </h2>
        <div class="workbench__grid">
          <a
            v-for="entry in commonEntries"
            :key="entry.key"
            class="wb-cell"
            :class="entry.colorBg ? '' : `wb-cell--${entry.key}`"
            :style="entryStyle(entry)"
            :href="entry.href"
            :target="entry.href ? '_blank' : undefined"
            :rel="entry.href ? 'noopener noreferrer' : undefined"
          >
            <span v-if="entry.to" class="wb-cell__router-wrap">
              <RouterLink :to="entry.to" class="wb-cell__link">
                <span class="wb-cell__icon-wrap">
                  <Icon :icon="entry.icon" class="wb-cell__icon" width="22" height="22" aria-hidden="true" />
                </span>
                <span class="wb-cell__label">{{ entry.label }}</span>
              </RouterLink>
            </span>
            <span v-else class="wb-cell__link">
              <span class="wb-cell__icon-wrap">
                <Icon :icon="entry.icon" class="wb-cell__icon" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="wb-cell__label">{{ entry.label }}</span>
            </span>
          </a>
        </div>
      </section>

      <section class="workbench__section">
        <h2 class="workbench__section-title">
          全部分区
        </h2>
        <div class="workbench__grid">
          <RouterLink
            v-for="p in partitions"
            :key="p.key"
            class="wb-cell"
            :class="`wb-cell--${p.key}`"
            :to="`/partition/${encodeURIComponent(p.name)}`"
          >
            <span class="wb-cell__link">
              <span class="wb-cell__icon-wrap">
                <Icon :icon="p.icon" class="wb-cell__icon" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="wb-cell__label">{{ p.name }}</span>
            </span>
          </RouterLink>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped lang="scss">
/* 工作台：页面直接铺入口卡片网格；取色全部走 token，暗色自动适配 */
.workbench {
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: 4px 12px calc(28px + env(safe-area-inset-bottom, 0px));
  color: var(--color-text);
}

.workbench__header {
  padding: 8px 4px 14px;
}

.workbench__title {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.workbench__subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

.workbench__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.workbench__section-title {
  margin: 0 0 10px;
  padding: 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.workbench__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

/* 入口卡：可点按的列表卡，hover 才浮起；图标用主色浅底 */
.wb-cell {
  display: block;
  min-width: 0;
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

.wb-cell__router-wrap {
  display: block;
  width: 100%;
}

.wb-cell__link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 6px 12px;
  text-decoration: none;
  color: inherit;

  &:hover {
    color: inherit;
  }
}

.wb-cell__icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  /* 默认主色浅底；接口下发 colorBg/colorFg 时经内联变量覆盖 */
  background: var(--cell-bg, var(--accent-soft));
  transition: background 0.15s ease;
}

.wb-cell__icon {
  flex-shrink: 0;
  color: var(--cell-fg, var(--accent));
}

.wb-cell__label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  text-align: center;
  color: var(--color-text);
}

/* 窄屏：保持 4 列，压缩卡片内边距避免溢出 */
@media screen and (max-width: 480px) {
  .workbench__grid {
    gap: 8px;
  }

  .wb-cell__link {
    padding: 12px 4px 10px;
  }

  .wb-cell__icon-wrap {
    width: 40px;
    height: 40px;
  }
}

@media screen and (min-width: 769px) {
  .workbench__grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 12px;
  }
}
</style>
