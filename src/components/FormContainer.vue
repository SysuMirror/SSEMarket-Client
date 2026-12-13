<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'

import { useSlots } from 'vue'

import FormInput from '@/components/FormInput.vue'

defineProps({
  title: {
    type: String,
    default: '',
  },
  subtitle: {
    type: String,
    default: '',
  },
  formName: {
    type: String,
    required: false,
    default: '提交',
  },
  disabled: {
    type: Boolean,
    required: false,
    default: false,
  },
  formData: {
    type: Array<CustomFormData>,
    required: true,
  },
})

defineEmits(['submitForm'])

/* 各字段可注入输入框右侧扩展区（如发码胶囊钮）：插槽名固定为 suffix-<字段id> */
const slots = useSlots()
function hasSuffixSlot(id: string) {
  return Boolean(slots[`suffix-${id}`])
}
</script>

<template>
  <div class="auth-card">
    <header v-if="title || subtitle" class="auth-card__head">
      <h1 v-if="title" class="auth-card__title">
        {{ title }}
      </h1>
      <p v-if="subtitle" class="auth-card__sub">
        {{ subtitle }}
      </p>
    </header>
    <form class="auth-card__form" @submit.prevent="$emit('submitForm')">
      <FormInput
        v-for="item in formData"
        :id="item.id"
        :key="item.id"
        v-model="item.value"
        :label="item.label"
        :name="item.id"
        :type="item.type || ''"
        :autocomplete="item.autocomplete || 'off'"
        :autocapitalize="item.type === 'email' || item.type === 'password' ? 'none' : undefined"
        :spellcheck="item.type === 'email' || item.type === 'password' ? false : undefined"
      >
        <template v-if="hasSuffixSlot(item.id)" #suffix>
          <slot :name="`suffix-${item.id}`" />
        </template>
      </FormInput>
      <div class="auth-card__slot">
        <slot />
      </div>
      <button
        :disabled="disabled"
        class="auth-btn auth-btn--primary"
        type="submit"
      >
        {{ disabled ? '请填写完整信息' : formName }}
      </button>
    </form>
  </div>
</template>

<style scoped lang="scss">
/* 通用内容卡：token 卡底 + 1px 边框 + 大圆角 + 大内边距，轻阴影与页面底拉开层次 */
.auth-card {
  width: 100%;
  box-sizing: border-box;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  padding: 1.75rem 1.5rem 2rem;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.06);
}

/* 暗色下阴影加深，保证卡片层次可感知（装饰性半透明黑） */
:global(body.dark-mode) .auth-card {
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
}

@media (min-width: 640px) {
  .auth-card {
    padding: 2.25rem 2rem 2.5rem;
  }
}

.auth-card__head {
  margin-bottom: 1.25rem;
  text-align: center;
}

.auth-card__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
  line-height: 1.35;
}

.auth-card__sub {
  margin: 0.375rem 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-secondary);
}

.auth-card__form {
  margin: 0;
}

.auth-card__slot {
  margin-top: 0.25rem;
}

/* 主按钮：全局按钮已是主色胶囊，这里只补全宽与尺寸 */
.auth-btn {
  margin-top: 1.25rem;
  width: 100%;
  height: 44px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
</style>
