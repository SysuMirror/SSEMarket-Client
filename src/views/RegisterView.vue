<!-- eslint-disable regexp/no-super-linear-backtracking -->
<script lang="ts" setup>
import type { CustomFormData } from '@/composables/FormExam'
import { Icon } from '@iconify/vue'
import { computed, ref, useTemplateRef } from 'vue'

import { useRouter } from 'vue-router'

import { getInfo } from '@/api/info/getInfo'
import { userRegister } from '@/api/LoginAndRegister/register'

import { sendCode } from '@/api/LoginAndRegister/utils'
import AuthSteps from '@/components/AuthSteps.vue'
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

/* ===== 三步向导编排（纯 UI：仅控制步骤显隐与跳步，表单数据、校验与提交逻辑零改动） ===== */

const stepLabels = ['验证', '输入', '完成']
const currentStep = ref(1)

/* 各步骤渲染的字段：过滤自同一表单数组（共享对象引用，已填值跨步自然保留） */
const stepFieldIds: Record<number, string[]> = {
  1: ['email', 'cd_key'],
  2: ['v_code'],
  3: ['username', 'password', 'password2'],
}

const stepFields = computed(() => {
  const ids = stepFieldIds[currentStep.value] ?? []
  return registerForm.value.filter(item => ids.includes(item.id))
})

/* 卡片头标题 / 副标题随步骤变化 */
const stepTitle = computed(() => `创建账号 ${stepLabels[currentStep.value - 1]}`)

const stepSubtitles: Record<number, string> = {
  1: '填写邮箱与邀请码，验证码将发送至邮箱',
  2: '输入发送到邮箱的验证码',
  3: '设置用户名与密码，完成注册',
}

const stepSubtitle = computed(() => stepSubtitles[currentStep.value] ?? '')

/* 仅最后一步沿用原「信息完整才可提交」门控；前两步点击时校验并以 showMsg 提示 */
const stepBtnDisabled = computed(() => currentStep.value === 3 && !correct.value)

/* 每步主按钮文案：发送验证码 / 下一步 / 注册 */
const stepBtnText = computed(() => {
  if (currentStep.value === 1)
    return isCounting.value ? `已发送 ${remaining.value}s` : '发送验证码'
  if (currentStep.value === 2)
    return '下一步'
  return stepBtnDisabled.value ? '请填写完整信息' : '注册'
})

/* Step 1：校验邮箱格式与邀请码非空 → 复用原发码逻辑，成功（倒计时启动）即进入下一步 */
async function stepVerifyAction() {
  // 验证码已发送且仍在倒计时内：点击直接进入下一步，避免已发码后被拦在本步
  if (isCounting.value) {
    currentStep.value = 2
    return
  }
  if (!emailIsCorrect.value) {
    showMsg('请输入正确的邮箱地址')
    return
  }
  if (!registerForm.value[5].value.trim()) {
    showMsg('请填写邀请码')
    return
  }
  await sendCodeAction()
  // 原发码函数仅在成功时启动倒计时，以其作为发码成功信号决定是否跳步
  if (isCounting.value)
    currentStep.value = 2
}

/* Step 2：验证码非空即进入下一步；重发由输入框内嵌胶囊完成（仅重发不跳步） */
function stepCodeAction() {
  if (!registerForm.value[4].value.trim()) {
    showMsg('请输入验证码')
    return
  }
  currentStep.value = 3
}

/* 返回：非第 1 步回上一步（表单值保留），第 1 步退回上一路由 */
function goBack() {
  if (currentStep.value > 1)
    currentStep.value -= 1
  else
    router.back()
}

/* 各步骤主动作统一入口：供主按钮点击与表单回车提交共用 */
async function stepAction() {
  if (currentStep.value === 1) {
    await stepVerifyAction()
  }
  else if (currentStep.value === 2) {
    stepCodeAction()
  }
  else {
    await registerAction()
  }
}
</script>

<template>
  <div class="auth-wizard">
    <!-- 返回箭头：非第 1 步回上一步（保留已填值），第 1 步退回上一路由 -->
    <button type="button" class="wizard-back" aria-label="返回" @click="goBack">
      <Icon icon="tabler:chevron-left" width="22" height="22" />
    </button>

    <!-- 步骤指示器（纯展示） -->
    <AuthSteps class="auth-wizard__steps" :current="currentStep" :labels="stepLabels" />

    <FormContainer
      :title="stepTitle"
      :subtitle="stepSubtitle"
      form-name="注册"
      :form-data="stepFields"
      :disabled="stepBtnDisabled"
      @submit-form="stepAction"
    >
      <!-- Step 2：验证码输入框内嵌重发胶囊（仅重发，不跳步） -->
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

      <!-- 每步主按钮（发送验证码 / 下一步 / 注册），h 44 主色胶囊实心 -->
      <button type="button" class="step-btn" :disabled="stepBtnDisabled" @click="stepAction">
        {{ stepBtnText }}
      </button>

      <div class="reg-toolbar">
        <!-- 记住我仅在最后一步出现：原生 input 承载勾选状态（提交时读取 checked），仅视觉隐藏 -->
        <label v-if="currentStep === 3" class="auth-check">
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
  </div>
</template>

<style scoped lang="scss">
.auth-wizard {
  position: relative;
  width: 100%;
}

/* 步骤指示器与卡片之间留出间距 */
.auth-wizard__steps {
  margin-bottom: 1rem;
}

/* 返回箭头：悬浮于卡片左上角的圆形幽灵钮 */
.wizard-back {
  position: absolute;
  top: 12px;
  left: 10px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }
}

/* 隐藏 FormContainer 内置提交按钮：分步后每步主动作由槽内自定义主按钮承担（便于按步 showMsg 校验） */
.auth-wizard :deep(.auth-btn) {
  display: none;
}

/* 每步主按钮：与全局主按钮同规格（主色胶囊实心、全宽、44 高） */
.step-btn {
  margin-top: 1.25rem;
  width: 100%;
  height: 44px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.02em;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
}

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
  background: var(--color-primary);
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
  margin-left: auto;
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
