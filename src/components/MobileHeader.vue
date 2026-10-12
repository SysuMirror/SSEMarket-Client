<script lang="ts" setup>
import type { Ref } from 'vue'
import { Icon } from '@iconify/vue'
import { computed, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import ModeButton from '@/components/ModeButton.vue'
import { useHeaderSearch } from '@/composables/useHeaderSearch'

const route = useRoute()

// 搜索页自身已有搜索框，顶栏胶囊在那里纯属冗余（两框叠着），隐藏
const onSearchPage = computed(() => route.name === 'Search')

// 只读搜索胶囊：滚动热词照常轮换，点击整颗进搜索页（不在此处输入）。
// useHeaderSearch 的 inputRef 仅 search() 提交时使用，胶囊场景不会触发，此处收窄复用其热词轮换
const pill = useTemplateRef<HTMLAnchorElement>('pill')
const { searchPlaceholder, showRollingPlaceholder } = useHeaderSearch(pill as unknown as Ref<HTMLInputElement | null>)
</script>

<template>
  <div class="site-header">
    <!-- 品牌：logo + 站名，点击回首页 -->
    <RouterLink to="/" class="site-header__brand" aria-label="SSE MARKET 首页">
      <img src="/favicon-32x32.png" alt="" class="site-header__logo" aria-hidden="true">
    </RouterLink>

    <!-- 搜索胶囊：滚动热词 + 放大镜，点击进入搜索页（搜索页内隐藏） -->
    <RouterLink v-if="!onSearchPage" to="/search" ref="pill" class="site-header__search" aria-label="搜索">
      <Transition name="hot-query-roll" mode="out-in">
        <span v-if="showRollingPlaceholder" :key="searchPlaceholder" class="site-header__search-hot">
          {{ searchPlaceholder }}
        </span>
        <span v-else class="site-header__search-hot site-header__search-hot--fallback">搜索感兴趣的内容</span>
      </Transition>
      <Icon icon="tabler:search" width="17" height="17" class="site-header__search-icon" aria-hidden="true" />
    </RouterLink>

    <!-- 右侧动作：小秋 / 音乐 / 深色模式 -->
    <nav class="site-header__actions" aria-label="快捷入口">
      <RouterLink
        to="/smart-xiaoqiu"
        class="site-header__action"
        aria-label="小秋"
      >
        <Icon icon="tabler:sparkles" width="22" height="22" aria-hidden="true" />
      </RouterLink>
      <RouterLink
        to="/music"
        class="site-header__action"
        aria-label="音乐"
      >
        <Icon icon="tabler:music" width="22" height="22" aria-hidden="true" />
      </RouterLink>
      <ModeButton class="site-header__action site-header__mode" />
    </nav>
  </div>
</template>

<style lang="scss" scoped>
/* 移动端简化顶栏：品牌 + 胶囊搜索 + 右侧动作，高度走全局导航变量。
   背景由父层 site-header-stack 提供（移动端不透明，无需毛玻璃） */
.site-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 10px;
  min-height: var(--layout-nav-h, 2.75rem);
  height: var(--layout-nav-h, 2.75rem);
  box-sizing: border-box;
  padding: 0 12px;
  background: transparent;
  color: var(--color-text);
  box-shadow: none;
  overflow: visible;
}

/* 品牌区 */
.site-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  text-decoration: none;
}

.site-header__logo {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  object-fit: contain;
}

/* 搜索胶囊：滚动热词轮换，点击整颗进搜索页 */
.site-header__search {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 1;
  min-width: 0;
  height: 34px;
  margin-left: 4px;
  padding: 0 6px 0 14px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  text-decoration: none;
  transition: background 0.15s ease;

  &:active {
    background: var(--color-hover);
  }
}

.site-header__search-hot {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--color-text-muted);
}

.site-header__search-icon {
  flex-shrink: 0;
  color: var(--color-text-secondary);
}

/* 热词上下滚动过渡 */
.hot-query-roll-enter-active,
.hot-query-roll-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}

.hot-query-roll-enter-from {
  opacity: 0;
  transform: translateY(55%);
}

.hot-query-roll-leave-to {
  opacity: 0;
  transform: translateY(-55%);
}

/* 右侧动作区：圆形图标按钮（胶囊隐藏时靠 margin-auto 贴右） */
.site-header__actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  margin-left: auto;
}

.site-header__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  color: var(--color-text-secondary);
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}
</style>
