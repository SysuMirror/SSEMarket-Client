<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'
import { Icon } from '@iconify/vue'

import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { updatePassword } from '@/api/LoginAndRegister/forgetPwd'
import { sendCode } from '@/api/LoginAndRegister/utils'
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
    <!-- 发码胶囊钮：内嵌于验证码输入框右侧 -->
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
    <ul class="pwd-rules">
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
    <div class="reset-footer">
      <router-link class="auth-link" to="/auth/login">
        返回登录
      </router-link>
    </div>
  </FormContainer>
</template>

<style scoped lang="scss">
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
