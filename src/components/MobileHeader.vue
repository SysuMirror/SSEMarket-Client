<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import ModeButton from '@/components/ModeButton.vue'
</script>

<template>
  <div class="site-header">
    <!-- 品牌：logo + 站名，点击回首页 -->
    <RouterLink to="/" class="site-header__brand" aria-label="软工集市首页">
      <img src="/favicon-32x32.png" alt="" class="site-header__logo" aria-hidden="true">
      <span class="site-header__title">软工集市</span>
    </RouterLink>

    <!-- 右侧动作：搜索 / 小秋 / 音乐 / 深色模式 -->
    <nav class="site-header__actions" aria-label="快捷入口">
      <RouterLink
        to="/search"
        class="site-header__action"
        aria-label="搜索"
      >
        <Icon icon="tabler:search" width="22" height="22" aria-hidden="true" />
      </RouterLink>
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

/* 右侧动作区：圆形图标按钮（搜索入口收进图标，点击进搜索页） */
.site-header__actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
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

</style>
