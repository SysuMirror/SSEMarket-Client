<script setup lang="ts">
defineOptions({
  inheritAttrs: false,
})
const info = defineModel({
  type: String,
  required: true,
})
</script>

<template>
  <div class="field">
    <label
      class="field__label"
      :for="$attrs.id as string"
    >{{ $attrs.label }}</label>
    <input
      v-model="info"
      class="field__input"
      v-bind="$attrs"
      required
    >
  </div>
</template>

<style scoped lang="scss">
.field {
  width: 100%;
  margin-bottom: 14px;
  text-align: left;
}

.field__label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--color-text-secondary);
}

/* 输入框：tag 底、无边框、focus 主色描边（参照顶栏搜索框写法） */
.field__input {
  width: 100%;
  height: 44px;
  box-sizing: border-box;
  padding: 0 14px;
  border: none;
  outline: none;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 15px;
  font-family: inherit;
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }

  /* 浏览器自动填充时保持底色与文字色，避免默认黄底破坏样式 */
  &:-webkit-autofill {
    -webkit-box-shadow: 0 0 0 1000px var(--color-tag-bg) inset;
    -webkit-text-fill-color: var(--color-text);
    caret-color: var(--color-text);
    transition: background-color 9999s ease-in-out 0s;
  }

  &:-webkit-autofill:focus {
    background: var(--color-card);
    -webkit-box-shadow:
      0 0 0 1.5px var(--accent),
      0 0 0 1000px var(--color-card) inset;
  }
}
</style>
