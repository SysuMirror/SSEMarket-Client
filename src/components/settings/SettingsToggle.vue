<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    hint?: string
    modelValue: boolean
    disabled?: boolean
  }>(),
  {
    hint: '',
    disabled: false,
  },
)
defineEmits<{
  'update:modelValue': [value: boolean]
}>()
</script>

<template>
  <div class="settings-toggle">
    <div class="settings-toggle__text">
      <span class="settings-toggle__title">{{ title }}</span>
      <span v-if="hint" class="settings-toggle__hint">{{ hint }}</span>
    </div>
    <button
      type="button"
      class="settings-toggle__switch"
      :class="{ 'settings-toggle__switch--on': modelValue }"
      :disabled="disabled"
      role="switch"
      :aria-label="title"
      :aria-checked="modelValue"
      @click="$emit('update:modelValue', !modelValue)"
    >
      <span class="settings-toggle__knob" />
    </button>
  </div>
</template>

<style scoped lang="scss">
/* 开关行：48~56px 行高；开关激活色用主色 */
.settings-toggle {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 52px;
  box-sizing: border-box;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-hr);
  background: var(--color-card);

  &:last-child {
    border-bottom: none;
  }

  &__text {
    flex: 1;
    min-width: 0;
  }

  &__title {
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

  &__switch {
    position: relative;
    flex-shrink: 0;
    width: 40px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: var(--radius-full);
    background: var(--color-tag-bg);
    cursor: pointer;
    transition: background 0.2s ease;
    -webkit-tap-highlight-color: transparent;

    &--on {
      background: var(--color-primary);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    /* 透明热区：轨道只有 22px 高，实际可点范围上下各扩 9px（>= 40px） */
    &::after {
      content: '';
      position: absolute;
      inset: -9px -2px;
    }
  }

  &__knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    /* 旋钮恒为白：取 token 中「彩色底上的白」 */
    background: var(--color-unread-text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
    transition: transform 0.2s ease;
  }

  &__switch--on &__knob {
    transform: translateX(18px);
  }
}
</style>
