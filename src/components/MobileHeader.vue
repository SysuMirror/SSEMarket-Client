<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { useTemplateRef } from 'vue'
import ModeButton from '@/components/ModeButton.vue'
import { useHeaderSearch } from '@/composables/useHeaderSearch'

const sinfo = useTemplateRef<HTMLInputElement>('sinfo')
const {
  onSearchInput,
  search,
  searchModeButtonText,
  searchPlaceholder,
  showRollingPlaceholder,
  toggleSearchMode,
} = useHeaderSearch(sinfo)
</script>

<template>
  <div class="site-header">
    <!-- 品牌：logo + 站名，点击回首页 -->
    <RouterLink to="/" class="site-header__brand" aria-label="软工集市首页">
      <img src="/favicon-32x32.png" alt="" class="site-header__logo" aria-hidden="true">
      <span class="site-header__title">软工集市</span>
    </RouterLink>

    <!-- 胶囊搜索框：保留滚动热词与模式切换 -->
    <form class="site-header__search" @submit.prevent="search">
      <label class="search-input-wrap" for="sinfo">
        <Icon icon="tabler:search" class="search-icon" width="16" height="16" aria-hidden="true" />
        <input
          id="sinfo"
          ref="sinfo"
          name="sinfo"
          class="search-input"
          @input="onSearchInput"
        >
        <button
          type="button"
          class="search-mode-toggle search-mode-toggle--in-field"
          @click.stop="toggleSearchMode"
        >
          {{ searchModeButtonText }}
        </button>
        <Transition name="hot-query-roll" mode="out-in">
          <span v-if="showRollingPlaceholder" :key="searchPlaceholder" class="rolling-placeholder">
            {{ searchPlaceholder }}
          </span>
        </Transition>
      </label>
    </form>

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

.site-header__title {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.3px;
  color: var(--accent);
  white-space: nowrap;
}

/* 极窄屏隐藏站名，保搜索与动作可用 */
@media screen and (max-width: 359px) {
  .site-header__title {
    display: none;
  }
}

/* 居中胶囊搜索框 */
.site-header__search {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;

  .search-input-wrap {
    --search-toggle-w: 3.6em;
    flex: 1;
    min-width: 0;
    position: relative;
    display: flex;
    align-items: center;
    height: 34px;
    background: var(--color-tag-bg);
    border: none;
    border-radius: var(--radius-full);
    padding: 0 8px;
    gap: 6px;
    transition: box-shadow 0.15s ease, background 0.15s ease;

    &:focus-within {
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }

  .search-icon {
    flex-shrink: 0;
    color: var(--color-text-muted);
  }

  .search-input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    padding-right: calc(var(--search-toggle-w) + 4px);
    font-size: 14px;
    border: none;
    background: transparent;
    color: var(--color-text);
    line-height: 1;

    &:focus {
      outline: none;
    }

    &::placeholder {
      color: var(--color-text-muted);
    }
  }

  .search-mode-toggle--in-field {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    height: 22px;
    padding: 0 8px;
    border: none;
    border-radius: var(--radius-full);
    background: var(--color-hover);
    color: var(--color-text-secondary);
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.15s ease;

    &:hover {
      background: var(--color-active);
    }
  }

  .rolling-placeholder {
    position: absolute;
    left: 32px;
    right: calc(var(--search-toggle-w) + 16px);
    top: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: 14px;
    line-height: 1;
    white-space: nowrap;
    text-overflow: ellipsis;
    pointer-events: none;
  }
}

/* 右侧动作区：圆形图标按钮 */
.site-header__actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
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

/* 热词滚动动画 */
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
</style>
