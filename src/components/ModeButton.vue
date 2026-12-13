<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { colorMode, setColorMode, type ColorMode } from '@/composables/useColorMode'

// 主题引导已移至 main.ts（首帧前同步应用）；此处为移动端顶栏入口，单按钮循环三态
const cycle: ColorMode[] = ['light', 'dark', 'auto']

const MODE_META: Record<ColorMode, { icon: string, label: string }> = {
  light: { icon: 'tabler:sun', label: '浅色模式' },
  dark: { icon: 'tabler:moon', label: '深色模式' },
  auto: { icon: 'tabler:device-desktop-analytics', label: '跟随系统' },
}

const meta = computed(() => MODE_META[colorMode.value])

function changeMode() {
  const next = cycle[(cycle.indexOf(colorMode.value) + 1) % cycle.length]
  setColorMode(next)
}
</script>

<template>
  <button
    type="button"
    class="mode-select"
    :aria-label="meta.label"
    :title="meta.label"
    @click="changeMode"
  >
    <Icon :icon="meta.icon" />
  </button>
</template>

<style scoped lang="scss">
/* 原生 button 重置：外观交给使用处的 action 类（如 site-header__action） */
.mode-select {
  appearance: none;
  border: none;
  padding: 0;
  background: transparent;
  font-family: inherit;
  color: var(--color-text, #0f172a);
  display: flex;
  align-items: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.mode-select :deep(svg) {
  color: inherit;
  fill: currentColor;
}
</style>
