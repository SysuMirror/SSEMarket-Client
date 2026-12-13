<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    modelValue: string
    type?: string
    placeholder?: string
    autocomplete?: string
    inputmode?: 'text' | 'numeric' | 'tel' | 'email' | 'url' | 'none'
  }>(),
  {
    type: 'text',
    placeholder: '',
    autocomplete: 'off',
    inputmode: 'text',
  },
)
defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <label class="settings-input">
    <span class="settings-input__label">{{ label }}</span>
    <input
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :inputmode="inputmode"
      class="settings-input__field"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
  </label>
</template>

<style scoped lang="scss">
/* 输入框：浅灰底无边框，聚焦主色描边（与顶栏搜索框同款交互） */
.settings-input {
  display: block;
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }

  &__label {
    display: block;
    margin-bottom: 6px;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  &__field {
    width: 100%;
    box-sizing: border-box;
    padding: 10px 12px;
    font-size: 14px;
    font-family: inherit;
    color: var(--color-text);
    background: var(--color-tag-bg);
    border: none;
    border-radius: var(--radius-md);
    outline: none;
    transition:
      background 0.15s ease,
      box-shadow 0.15s ease;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }
}
</style>
