<script lang="ts" setup>
import { useRoute } from 'vue-router'

const route = useRoute()

const mainTabs = [
  { to: '/', label: '主页' },
  { to: '/smart-xiaoqiu', label: '小秋' },
  { to: '/partitions', label: '分区' },
  { to: '/rating', label: '打分' },
  { to: '/shop', label: '商城' },
]

const isTabActive = (to: string) => {
  if (to === '/') return route.path === '/'
  return route.path.startsWith(to)
}
</script>

<template>
  <nav v-scroll-fade class="partition-strip-wrap" style="--xfade-bg: var(--color-nav-bg)" role="list">
    <RouterLink
      v-for="tab in mainTabs"
      :key="tab.to"
      :to="tab.to"
      class="partition-tab"
      :class="{ 'partition-tab--active': isTabActive(tab.to) }"
      role="listitem"
    >
      <span class="partition-tab__label">{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
/* 移动端分区横条：毛玻璃底 + 横向滚动 pill 列表 */
.partition-strip-wrap {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  gap: 6px;
  box-sizing: border-box;
  padding: 8px 12px;
  overflow-x: auto;
  scrollbar-width: none;
  background: var(--color-nav-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  &::-webkit-scrollbar {
    display: none;
  }
}

.partition-tab {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 6px 16px;
  text-decoration: none;
  color: var(--color-text-secondary);
  background: transparent;
  border: none;
  border-radius: var(--radius-full);
  -webkit-tap-highlight-color: transparent;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &:active {
    opacity: 0.7;
  }

  &__label {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.3;
    white-space: nowrap;
  }

  /* 激活项：主色 soft 底 + 主色字 */
  &--active {
    color: var(--accent);
    background: var(--accent-soft);

    &:hover {
      color: var(--accent);
      background: var(--accent-soft);
    }

    .partition-tab__label {
      font-weight: 700;
    }
  }
}
</style>
