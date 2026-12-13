<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { ref } from 'vue'
import ShopSidebar from '@/components/ShopSidebar.vue'

const isSidebarVisible = ref(false)

function toggleSidebar() {
  isSidebarVisible.value = !isSidebarVisible.value
}

function closeSidebar() {
  isSidebarVisible.value = false
}
</script>

<template>
  <div
    class="floating-ball"
    role="button"
    :aria-label="isSidebarVisible ? '收起菜单' : '展开菜单'"
    @click="toggleSidebar"
  >
    <Icon
      :icon="isSidebarVisible ? 'tabler:chevron-left' : 'tabler:menu-2'"
      width="22"
      height="22"
      aria-hidden="true"
    />
  </div>
  <div v-if="isSidebarVisible" class="shop-sidebar-container">
    <ShopSidebar @close="closeSidebar" />
  </div>
</template>

<style scoped>
.floating-ball {
  position: fixed;
  top: max(12px, calc(env(safe-area-inset-top, 0px) + 8px));
  right: max(10px, calc(env(safe-area-inset-right, 0px) + 6px));
  left: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-ball-bg);
  color: var(--color-ball-text);
  box-shadow: var(--color-ball-box-shadow);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  z-index: 1000;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

.floating-ball:hover {
  transform: scale(1.05);
  box-shadow: var(--shadow-float);
}

.floating-ball:active {
  transform: scale(0.95);
}

.shop-sidebar-container {
  position: fixed;
  top: 0;
  left: 0;
  width: 0%;
  height: 100%;
  background: var(--color-card);
  box-shadow: 2px 0 12px rgba(0, 0, 0, 0.1);
  z-index: 999;
  transition: transform 0.3s ease;
}
</style>
