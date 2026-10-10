<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, ref, useAttrs, useSlots } from 'vue'

defineOptions({
  inheritAttrs: false,
})
const info = defineModel({
  type: String,
  required: true,
})

const attrs = useAttrs()
const slots = useSlots()

/* 密码框显示/隐藏切换：纯展示层行为，仅切换 input 的 type，不改动 v-model 与校验 */
const pwdVisible = ref(false)
const isPassword = computed(() => attrs.type === 'password')
const inputType = computed(() => {
  if (isPassword.value)
    return pwdVisible.value ? 'text' : 'password'
  return (attrs.type as string | undefined) ?? ''
})

/* 右侧扩展区是否存在（外部可通过 suffix 插槽注入内嵌按钮，如发码胶囊钮） */
const hasSuffix = computed(() => Boolean(slots.suffix))
</script>

<template>
  <div class="field">
    <label
      class="field__label"
      :for="$attrs.id as string"
    >{{ $attrs.label }}</label>
    <div
      class="field__control"
      :class="{ 'field__control--eye': isPassword, 'field__control--suffix': hasSuffix }"
    >
      <input
        v-model="info"
        class="field__input"
        v-bind="$attrs"
        :type="inputType"
        required
      >
      <div v-if="isPassword || hasSuffix" class="field__extras">
        <slot name="suffix" />
        <button
          v-if="isPassword"
          type="button"
          class="field__eye"
          :aria-label="pwdVisible ? '隐藏密码' : '显示密码'"
          :aria-pressed="pwdVisible"
          @click="pwdVisible = !pwdVisible"
        >
          <Icon :icon="pwdVisible ? 'tabler:eye-off' : 'tabler:eye'" width="20" height="20" aria-hidden="true" />
        </button>
      </div>
    </div>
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

/* 控件行：相对定位，承载右侧扩展区（眼睛钮 / 内嵌按钮） */
.field__control {
  position: relative;
}

/* 输入框：浅底 + 1px 描边，focus 边框转主色、底转卡片色并叠加主色柔光（原 focus 环并入边框方案） */
.field__input {
  width: 100%;
  height: 44px;
  box-sizing: border-box;
  padding: 0 14px;
  border: 1px solid var(--color-border);
  outline: none;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 15px;
  font-family: inherit;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    background 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    border-color: var(--accent);
    background: var(--color-card);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }

  /* 右侧有扩展区时为内容让位 */
  .field__control--eye & {
    padding-right: 46px;
  }

  .field__control--suffix & {
    padding-right: 112px;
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
    border-color: var(--accent);
    -webkit-box-shadow:
      0 0 0 3px var(--accent-soft),
      0 0 0 1000px var(--color-card) inset;
  }
}

.field__extras {
  position: absolute;
  top: 50%;
  right: 5px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  transform: translateY(-50%);
}

/* 密码显示/隐藏：透明底圆形小钮，hover 泛灰，触控目标 36×36 */
.field__eye {
  width: 36px;
  height: 36px;
  padding: 0;
  background: transparent;
  color: var(--color-text-muted);

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }
}
</style>
