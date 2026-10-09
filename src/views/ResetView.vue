<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'
import { computed, ref } from 'vue'

import { useRouter } from 'vue-router'
import { updatePassword } from '@/api/LoginAndRegister/forgetPwd'
import { sendCode } from '@/api/LoginAndRegister/utils'
import FormContainer from '@/components/FormContainer.vue'
import { showMsg } from '@/components/MessageBox'
import { useFormExam } from '@/composables/FormExam'

const router = useRouter()
const form = ref<CustomFormData[]>([
  {
    id: 'email',
    value: '',
    label: '邮箱',
    type: 'email',
    autocomplete: 'email',
    reg: /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\])|(([a-z\-0-9]+\.)+[a-z]{2,}))$/i,
  },
  {
    id: 'password',
    value: '',
    label: '新密码',
    type: 'password',
    autocomplete: 'new-password',
    reg: /^(?![a-zA-Z]+$)(?![A-Z0-9]+$)(?![A-Z\W_]+$)(?![a-z0-9]+$)(?![a-z\W_]+$)(?![0-9\W_]+$)[\s\S]{8,12}/,
  },
  {
    id: 'password2',
    value: '',
    label: '确认新密码',
    type: 'password',
    reg: /^(?![a-zA-Z]+$)(?![A-Z0-9]+$)(?![A-Z\W_]+$)(?![a-z0-9]+$)(?![a-z\W_]+$)(?![0-9\W_]+$)[\s\S]{8,12}/,
  },
  {
    id: 'code',
    value: '',
    label: '验证码',
  },
])

const { correct } = useFormExam(form)

const passwordCorrect = computed(() => {
  return (
    form.value[1].reg?.test(form.value[1].value)
    && form.value[1].value === form.value[2].value
  )
})
const emailCorrect = computed(() => {
  return form.value[0].reg?.test(form.value[0].value)
})

async function resetHandler() {
  const email = form.value[0].value
  const password1 = form.value[1].value
  const password2 = form.value[2].value
  const code = form.value[3].value
  if (
    email
    && password1
    && password2
    && code
  ) {
    try {
      const res = await updatePassword(
        email,
        password1,
        password2,
        code,
      )
      if (res.code !== 200) {
        showMsg(res.msg)
        return
      }
      showMsg('重置密码成功', 'success')
      router.push('/auth/login')
    }
    catch (e) {
      console.error(e)
      showMsg('重置密码失败，请稍后再试', 'error')
    }
  }
  else {
    showMsg('不要输入空白信息')
  }
}

async function sendVerificationCode() {
  const email = form.value[0].value
  if (!email)
    return
  const res = await sendCode(email, 1)
  if (res.code !== 200) {
    showMsg(res.msg)
    return
  }
  showMsg('验证码已发送')
}
</script>

<template>
  <FormContainer
    title="重置密码"
    subtitle="验证邮箱后设置新密码"
    form-name="确认重置"
    :form-data="form"
    :disabled="!correct || !passwordCorrect"
    @submit-form="resetHandler"
  >
    <p class="reset-hint" :class="passwordCorrect ? 'reset-hint--ok' : 'reset-hint--warn'">
      {{
        passwordCorrect
          ? '密码格式与两次输入已符合要求'
          : '密码需含大小写字母、数字与特殊字符，长度 8–12 位，且两次输入一致'
      }}
    </p>
    <div class="reset-footer">
      <router-link class="auth-link" to="/auth/login">
        返回登录
      </router-link>
    </div>
    <button
      type="button"
      :disabled="!emailCorrect"
      class="auth-btn-secondary"
      @click="sendVerificationCode"
    >
      {{ emailCorrect ? '发送验证码' : '请先填写有效邮箱' }}
    </button>
  </FormContainer>
</template>

<style scoped lang="scss">
/* 密码规则提示：达标转语义成功色 */
.reset-hint {
  margin: 0.875rem 0 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-muted);
}

.reset-hint--ok {
  color: var(--color-success);
}

.reset-hint--warn {
  color: var(--color-text-secondary);
}

.reset-footer {
  display: flex;
  justify-content: center;
  margin-top: 0.875rem;
}

.auth-link {
  font-size: 14px;
  font-weight: 500;
  color: var(--color-link);
  text-decoration: none;
  transition: color 0.15s ease;
}

.auth-link:hover {
  color: var(--color-link-hover);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

/* 发送验证码：次要胶囊按钮 */
.auth-btn-secondary {
  margin-top: 0.875rem;
  width: 100%;
  height: 42px;
  background: var(--color-button-bg-secondary);
  color: var(--color-button-secondary);
  font-size: 14px;
  font-weight: 600;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:disabled {
    background: var(--color-tag-bg);
    color: var(--color-text-muted);
  }
}
</style>
