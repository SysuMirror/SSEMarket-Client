<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'
import { Icon } from '@iconify/vue'

import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { updatePassword } from '@/api/LoginAndRegister/forgetPwd'
import { sendCode } from '@/api/LoginAndRegister/utils'
import AuthSteps from '@/components/AuthSteps.vue'
import FormContainer from '@/components/FormContainer.vue'
import { showMsg } from '@/components/MessageBox'
import { useFormExam } from '@/composables/FormExam'
import { useResendCountdown } from '@/utils/FormExam'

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

/* 发码倒计时：纯 UI 防抖，仅控制胶囊钮禁用与文案，发送逻辑原样 */
const { remaining, isCounting, start: startCountdown } = useResendCountdown()

const sendPillText = computed(() => {
  if (isCounting.value)
    return `${remaining.value}s 后重发`
  return emailCorrect.value ? '发送验证码' : '先填写邮箱'
})

/* 密码要求清单：纯展示，勾/叉态按与新密码校验同源的规则推导（长度≥8；四类字符至少含三类；两次一致） */
const pwdRules = computed(() => {
  const pwd = form.value[1].value
  const pwd2 = form.value[2].value
  const categoryRes = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Z0-9]/i]
  const metCategories = categoryRes.filter(re => re.test(pwd)).length
  return [
    { key: 'length', label: '长度 8 位及以上', met: pwd.length >= 8 },
    { key: 'mix', label: '大写字母 / 小写字母 / 数字 / 特殊字符至少含三类', met: metCategories >= 3 },
    { key: 'match', label: '两次输入一致', met: pwd.length > 0 && pwd === pwd2 },
  ]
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
  startCountdown()
}

/* ===== 三步向导编排（纯 UI：仅控制步骤显隐与跳步，表单数据、校验与提交逻辑零改动） ===== */

const stepLabels = ['验证', '输入', '完成']
const currentStep = ref(1)

/* 各步骤渲染的字段：过滤自同一表单数组（共享对象引用，已填值跨步自然保留） */
const stepFieldIds: Record<number, string[]> = {
  1: ['email'],
  2: ['code'],
  3: ['password', 'password2'],
}

const stepFields = computed(() => {
  const ids = stepFieldIds[currentStep.value] ?? []
  return form.value.filter(item => ids.includes(item.id))
})

/* 卡片头标题 / 副标题随步骤变化 */
const stepTitle = computed(() => `重置密码 ${stepLabels[currentStep.value - 1]}`)

const stepSubtitles: Record<number, string> = {
  1: '验证邮箱后即可设置新密码',
  2: '输入发送到邮箱的验证码',
  3: '设置新密码并确认',
}

const stepSubtitle = computed(() => stepSubtitles[currentStep.value] ?? '')

/* 仅最后一步沿用原「密码规则通过才可提交」门控；前两步点击时校验并以 showMsg 提示 */
const stepBtnDisabled = computed(() => currentStep.value === 3 && (!correct.value || !passwordCorrect.value))

/* 每步主按钮文案：发送验证码 / 下一步 / 重置密码 */
const stepBtnText = computed(() => {
  if (currentStep.value === 1)
    return isCounting.value ? `已发送 ${remaining.value}s` : '发送验证码'
  if (currentStep.value === 2)
    return '下一步'
  return stepBtnDisabled.value ? '请填写完整信息' : '重置密码'
})

/* Step 1：校验邮箱格式 → 复用原发码逻辑，成功（倒计时启动）即进入下一步 */
async function stepVerifyAction() {
  // 验证码已发送且仍在倒计时内：点击直接进入下一步，避免已发码后被拦在本步
  if (isCounting.value) {
    currentStep.value = 2
    return
  }
  if (!emailCorrect.value) {
    showMsg('请输入正确的邮箱地址')
    return
  }
  await sendVerificationCode()
  // 原发码函数仅在成功时启动倒计时，以其作为发码成功信号决定是否跳步
  if (isCounting.value)
    currentStep.value = 2
}

/* Step 2：验证码非空即进入下一步；重发由输入框内嵌胶囊完成（仅重发不跳步） */
function stepCodeAction() {
  if (!form.value[3].value.trim()) {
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
    await resetHandler()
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
      form-name="重置密码"
      :form-data="stepFields"
      :disabled="stepBtnDisabled"
      @submit-form="stepAction"
    >
      <!-- Step 2：验证码输入框内嵌重发胶囊（仅重发，不跳步） -->
      <template #suffix-code>
        <button
          type="button"
          class="send-pill"
          :disabled="!emailCorrect || isCounting"
          @click="sendVerificationCode"
        >
          {{ sendPillText }}
        </button>
      </template>

      <!-- Step 3：密码要求清单（纯展示，勾/叉随输入实时变化） -->
      <ul v-if="currentStep === 3" class="pwd-rules">
        <li
          v-for="rule in pwdRules"
          :key="rule.key"
          class="pwd-rules__item"
          :class="{ 'pwd-rules__item--met': rule.met }"
        >
          <Icon
            class="pwd-rules__icon"
            :icon="rule.met ? 'tabler:check' : 'tabler:x'"
            width="14"
            height="14"
            aria-hidden="true"
          />
          <span>{{ rule.label }}</span>
        </li>
      </ul>

      <!-- 每步主按钮（发送验证码 / 下一步 / 重置密码），h 44 主色胶囊实心 -->
      <button type="button" class="step-btn" :disabled="stepBtnDisabled" @click="stepAction">
        {{ stepBtnText }}
      </button>

      <div class="reset-footer">
        <router-link class="auth-link" to="/auth/login">
          返回登录
        </router-link>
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

/* 密码要求清单：未满足灰叉，满足转语义成功色勾 */
.pwd-rules {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0.875rem 0 0;
  padding: 0;
  list-style: none;
}

.pwd-rules__item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text-muted);
  transition: color 0.15s ease;
}

.pwd-rules__icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--color-text-muted);
  transition: color 0.15s ease;
}

.pwd-rules__item--met {
  color: var(--color-text-secondary);

  .pwd-rules__icon {
    color: var(--color-success);
  }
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
