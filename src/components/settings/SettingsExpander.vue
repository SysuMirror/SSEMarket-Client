<script setup lang="ts">
import { Icon } from '@iconify/vue'

defineProps<{
  label: string
  value?: string
  open: boolean
  hint?: string
}>()
defineEmits<{
  'update:open': [value: boolean]
}>()
</script>

<template>
  <div class="settings-expander">
    <div
      class="settings-expander__header"
      role="button"
      tabindex="0"
      @click="$emit('update:open', !open)"
      @keydown.enter.prevent="$emit('update:open', !open)"
      @keydown.space.prevent="$emit('update:open', !open)"
    >
      <div class="settings-expander__text">
        <span class="settings-expander__label">{{ label }}</span>
        <span v-if="hint" class="settings-expander__hint">{{ hint }}</span>
      </div>
      <div class="settings-expander__right">
        <span v-if="value" class="settings-expander__value">{{ value }}</span>
        <Icon
          class="settings-expander__arrow"
          :class="{ 'settings-expander__arrow--open': open }"
          icon="tabler:chevron-down"
          width="16"
          height="16"
          aria-hidden="true"
        />
      </div>
    </div>
    <div v-if="open" class="settings-expander__body">
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 展开行：头部 48~56px，展开区与头部用极淡分割线隔开 */
.settings-expander {
  &__header {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    box-sizing: border-box;
    padding: 12px 16px;
    background: var(--color-card);
    cursor: pointer;
    transition: background 0.15s ease;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      background: var(--color-hover);
    }
  }

  &__text {
    flex: 1;
    min-width: 0;
  }

  &__label {
    display: block;
    font-size: 14px;
    color: var(--color-text);
    line-height: 1.4;
  }

  &__hint {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.4;
  }

  &__right {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    max-width: 60%;
  }

  &__value {
    font-size: 14px;
    color: var(--color-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__arrow {
    flex-shrink: 0;
    color: var(--color-text-muted);
    transition: transform 0.2s ease;

    &--open {
      transform: rotate(180deg);
      color: var(--accent);
    }
  }

  &__body {
    padding: 14px 16px 16px;
    background: var(--color-card);
    border-top: 1px solid var(--color-hr);
  }
}
</style>
