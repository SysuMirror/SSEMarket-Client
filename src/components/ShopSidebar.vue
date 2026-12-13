<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const links = [
  { path: '/shop', label: '商城首页', icon: 'tabler:shopping-bag', match: (p: string) => /^\/shop\/?$/.test(p) || p.includes('/productdetail') },
  { path: '/shop/myproducts', label: '我的商品', icon: 'tabler:package', match: (p: string) => /myproducts/.test(p) },
  { path: '/shop/sale', label: '发布商品', icon: 'tabler:plus', match: (p: string) => /\/sale/.test(p) },
  { path: '/messages', label: '消息', icon: 'tabler:message', match: (p: string) => p.startsWith('/messages') },
  { path: '/', label: '返回主页', icon: 'tabler:home', match: (p: string) => p === '/' },
]

function isActive(link: (typeof links)[0]) {
  return link.match(route.path)
}
</script>

<template>
  <nav class="shop-sidebar" aria-label="商城导航">
    <p class="shop-sidebar__title">
      商城
    </p>
    <button
      v-for="link in links"
      :key="link.path"
      type="button"
      class="shop-sidebar__item"
      :class="{ 'shop-sidebar__item--on': isActive(link) }"
      @click="router.push(link.path)"
    >
      <Icon :icon="link.icon" width="18" height="18" aria-hidden="true" />
      <span>{{ link.label }}</span>
    </button>
  </nav>
</template>

<style scoped lang="scss">
/* 商城二级侧栏：与主侧栏同语言的贴边列表——通栏无卡片底/边框/阴影，
   直接坐在页面底色上；条目为胶囊行，激活 = 标签灰底 + 700 字重 */
.shop-sidebar {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  box-sizing: border-box;
}

.shop-sidebar__title {
  margin: 0 12px 6px;
  font-size: 12px;
  font-weight: 800;
  color: var(--color-text-muted);
  letter-spacing: 0.04em;
}

/* 导航项：胶囊行（icon + 文字），激活浅灰底加粗，与频道 chips 同语言 */
.shop-sidebar__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  cursor: pointer;
  text-align: left;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &--on,
  &--on:hover {
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-weight: 700;
  }

  &:hover:not(&--on) {
    background: var(--color-hover);
    color: var(--color-text);
  }
}
</style>
