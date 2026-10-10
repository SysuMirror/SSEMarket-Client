<!-- eslint-disable regexp/no-super-linear-backtracking -->
<script lang="ts" setup>
import type { CustomFormData } from '@/composables/FormExam'
import { Icon } from '@iconify/vue'
import { computed, ref, useTemplateRef } from 'vue'

import { useRouter } from 'vue-router'

import { getInfo } from '@/api/info/getInfo'
import { userRegister } from '@/api/LoginAndRegister/register'

import { sendCode } from '@/api/LoginAndRegister/utils'
import FormContainer from '@/components/FormContainer.vue'

import { showMsg } from '@/components/MessageBox.jsx'
import { useFormExam } from '@/composables/FormExam'
import { useUserStore } from '@/store/userStore'
import { useResendCountdown } from '@/utils/FormExam'

const router = useRouter()
const { setToken, setRefreshToken, setUserInfo } = useUserStore()
const rememberMe = useTemplateRef('rememberMe')

// const passwordReg = /^\S*(?=\S{6})(?=\S*\d)(?=\S*[A-Z])(?=\S*[a-z])(?=\S*[!@#$%^&*? ])\S+$/

const registerForm = ref<CustomFormData[]>([
  {
    id: 'username',
    value: '',
    label: '用户名',
    autocomplete: 'username',
  },
  {
    id: 'email',
    value: '',
    label: '邮箱',
    type: 'email',
    autocomplete: 'email',
  },
  {
    id: 'password',
    value: '',
    label: '密码',
    type: 'password',
    // reg: passwordReg,
    autocomplete: 'new-password',
  },
  {
    id: 'password2',
    value: '',
    label: '确认密码',
    // reg: passwordReg,
    type: 'password',
  },
  {
    id: 'v_code',
    value: '',
    label: '验证码',
  },
  {
    id: 'cd_key',
    value: '',
    label: '邀请码',
  },
])

const emailIsCorrect = computed(() => {
  const email = registerForm.value[1].value
  const reg = /^[\w.%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i
  return reg.test(email)
})

const { correct } = useFormExam(registerForm)

/* 发码倒计时：纯 UI 防抖，仅控制胶囊钮禁用与文案，发送逻辑原样 */
const { remaining, isCounting, start: startCountdown } = useResendCountdown()

const sendPillText = computed(() => {
  if (isCounting.value)
    return `${remaining.value}s 后重发`
  return emailIsCorrect.value ? '发送验证码' : '先填写邮箱'
})

// const passwordIsCorrect = computed(() => {
//   const password = registerForm.value[2].value
//   const password2 = registerForm.value[3].value
//   return password === password2 && passwordReg.test(password)
// })

async function sendCodeAction() {
  const email = registerForm.value[1].value
  if (!emailIsCorrect.value) {
    return
  }
  const data = await sendCode(email, 0)
  if (!data) {
    return
  }
  showMsg('验证码发送成功，请注意查收')
  startCountdown()
}

async function registerAction() {
  if (!correct.value) {
    return
  }

  const name = registerForm.value[0].value
  const email = registerForm.value[1].value
  const password = registerForm.value[2].value
  const password2 = registerForm.value[3].value
  const vcode = registerForm.value[4].value.trim() // 去除前后空格
  const cd_key = registerForm.value[5].value.trim() // 去除前后空格

  try {
    const resp = await userRegister(cd_key, email, name, password, password2, vcode)
    if (resp.code !== 200) {
      showMsg(resp.msg)
      return
    }

    const token = resp.data?.token
    const refreshToken = resp.data?.refresh_token
    if (!token || !refreshToken) {
      showMsg('注册成功，但登录信息异常，请手动登录')
      router.push('/auth/login')
      return
    }

    if (rememberMe.value?.checked) {
      localStorage.setItem('rememberMe', 'true')
    }
    else {
      localStorage.removeItem('rememberMe')
    }

    setToken(token)
    setRefreshToken(refreshToken)

    try {
      const info = await getInfo()
      setUserInfo(info)
    }
    catch (e) {
      console.error('获取用户信息失败', e)
    }

    showMsg('注册成功，已自动登录', 'success')
    router.push('/')
  }
  catch (error) {
    console.error('Register failed:', error)
    showMsg('注册失败，请稍后再试', 'error')
  }
}
</script>

<template>
  <FormContainer
    title="创建账号"
    subtitle="填写信息完成注册，验证码将发送至邮箱"
    form-name="注册"
    :form-data="registerForm"
    :disabled="!correct"
    @submit-form="registerAction"
  >
    <!-- 发码胶囊钮：内嵌于验证码输入框右侧 -->
    <template #suffix-v_code>
      <button
        type="button"
        class="send-pill"
        :disabled="!emailIsCorrect || isCounting"
        @click.prevent="sendCodeAction"
      >
        {{ sendPillText }}
      </button>
    </template>
    <div class="reg-toolbar">
      <label class="auth-check">
        <!-- 原生 input 承载勾选状态（提交时读取 checked），仅视觉隐藏 -->
        <input ref="rememberMe" type="checkbox" class="auth-check__input">
        <span class="auth-check__box" aria-hidden="true">
          <Icon class="auth-check__icon" icon="tabler:check" width="14" height="14" />
        </span>
        <span class="auth-check__text">记住我</span>
        <span class="auth-check__hint">下次自动登录</span>
      </label>
      <RouterLink class="auth-link" to="/auth/login">
        已有账号
      </RouterLink>
    </div>
  </FormContainer>
</template>

<style scoped lang="scss">
.reg-toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 0.25rem;
}

/* 记住我：自定义勾选框（原生 input 视觉隐藏但保留 checked 语义） */
.auth-check {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.5rem;
  cursor: pointer;
  font-size: 14px;
  color: var(--color-text-secondary);
  user-select: none;
}

.auth-check__input {
  position: absolute;
  top: 0;
  left: 0;
  width: 20px;
  height: 20px;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.auth-check__box {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 1px solid var(--color-border-strong);
  border-radius: 6px;
  background: transparent;
  color: var(--color-button);
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}

/* 勾选图标默认隐藏，选中后显现 */
.auth-check__box :deep(svg) {
  opacity: 0;
  transition: opacity 0.15s ease;
}

.auth-check__input:checked + .auth-check__box {
  background: var(--accent);
  border-color: var(--accent);
}

.auth-check__input:checked + .auth-check__box :deep(svg) {
  opacity: 1;
}

/* 键盘聚焦时给出可见焦点环 */
.auth-check__input:focus-visible + .auth-check__box {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.auth-check__text {
  line-height: 1.4;
}

.auth-check__hint {
  width: 100%;
  flex-basis: 100%;
  margin-left: 1.75rem;
  font-size: 13px;
  color: var(--color-text-muted);
  line-height: 1.35;
}

.auth-link {
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-link);
  text-decoration: none;
  transition: color 0.15s ease;
  padding-top: 0.125rem;
}

.auth-link:hover {
  color: var(--color-link-hover);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

/* 发送验证码：输入框内嵌右侧胶囊钮（主色柔光底 + 主色字），禁用降透明度 */
.send-pill {
  height: 30px;
  padding: 0 12px;
  flex-shrink: 0;
  white-space: nowrap;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;

  &:hover:not(:disabled) {
    background: var(--accent-soft);
    color: var(--accent-hover);
  }

  &:disabled {
    background: var(--accent-soft);
    color: var(--accent);
    opacity: 0.55;
  }
}
</style>
