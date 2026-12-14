<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'

import { Icon } from '@iconify/vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { reportDailyVisit } from '@/api/coin/coin'
import { getInfo } from '@/api/info/getInfo'
import { userLogin } from '@/api/LoginAndRegister/login'
import { onSsoProbeSettled, ssoLoginURL, ssoMode, ssoTry } from '@/api/sso/sso'
import FormContainer from '@/components/FormContainer.vue'
import { showMsg } from '@/components/MessageBox'

import { useUserStore } from '@/store/userStore'

const route = useRoute()
const router = useRouter()
const { token, refreshToken, setToken, setRefreshToken, setUserInfo } = useUserStore()

const fallbackNotice = ref(false)
const ssoManaged = ref(false)
const modeError = ref('')
const userTyped = ref(false)

const ssoErrorTexts: Record<string, string> = {
  state: '登录状态已过期或已使用，请重新发起统一登录',
  exchange: '统一登录服务暂时不可用，请稍后重试',
  conflict: '该统一身份已绑定其他集市账号',
  internal: '该账号没有软件工程学院内部权限，无法登录集市',
}

const form = ref<CustomFormData[]>([
  {
    id: 'email',
    label: '邮箱',
    value: '',
    type: 'email',
    autocomplete: 'email',
  },
  {
    id: 'password',
    label: '密码',
    value: '',
    type: 'password',
    autocomplete: 'current-password',
  },
])

const rememberMe = ref(true)

async function loginHandler() {
  const email = form.value[0].value
  const password = form.value[1].value
  if (!email.trim() || !password.trim()) {
    showMsg('请填写完整信息')
    return
  }
  try {
    const result = await userLogin(email, password)
    if (!result) {
      showMsg('登录失败', 'error')
      return
    }
    if (rememberMe.value)
      localStorage.setItem('rememberMe', 'true')
    else
      localStorage.removeItem('rememberMe')
    setToken(result.token)
    setRefreshToken(result.refresh_token)
    const info = await getInfo()
    setUserInfo(info)
    void reportDailyVisit()
    // 整页回到集市，让 nginx 按新种下的 SSO Cookie 重新判定前端包；
    // 仅做 SPA 路由切换会停留在匿名时期加载的旧包，管理员无法进入 Nova。
    window.location.replace(router.resolve(redirectTarget()).href)
    return
  }
  catch (error) {
    console.error('登录失败', error)
    showMsg(error instanceof Error && error.message ? error.message : '登录失败', 'error')
  }
}

function redirectTarget(): string {
  const query = route.query
  const redirect = typeof query.redirect === 'string' ? query.redirect : ''
  if (!(redirect.startsWith('/') && !redirect.startsWith('//')))
    return '/'
  const otherParams = new URLSearchParams()
  for (const key in query) {
    if (key === 'redirect' || key === 'error')
      continue
    const value = query[key]
    if (typeof value === 'string' && value)
      otherParams.append(key, value)
  }
  if (!otherParams.toString())
    return redirect
  return `${redirect}${redirect.includes('?') ? '&' : '?'}${otherParams.toString()}`
}

const ssoRegisterUrl = computed(() => {
  const target = new URL(router.resolve(redirectTarget()).href, window.location.origin).href
  return `https://sso.ssemarket.cn/register?redirect_uri=${encodeURIComponent(target)}`
})

async function tryAutoLogin(): Promise<boolean> {
  if (token.value || refreshToken.value) {
    const info = await getInfo()
    if (info && info.userID && info.userID !== 0) {
      setUserInfo(info)
      void reportDailyVisit()
      return true
    }
  }
  const silent = await ssoTry()
  if (silent.state !== 'ok')
    return false
  setToken(silent.token)
  setRefreshToken(silent.refresh_token)
  const info = await getInfo()
  setUserInfo(info)
  void reportDailyVisit()
  return true
}

function gotoSSOLogin() {
  window.location.href = ssoLoginURL()
}

watch(
  () => [form.value[0].value, form.value[1].value],
  () => {
    userTyped.value = true
  },
)

onMounted(async () => {
  const error = typeof route.query.error === 'string' ? route.query.error : ''
  if (error)
    modeError.value = ssoErrorTexts[error] ?? '统一登录失败，请重试'

  const stopSsoLate = onSsoProbeSettled(async (result) => {
    if (result.state !== 'ok' || userTyped.value || token.value || refreshToken.value)
      return
    if (!route.path.startsWith('/auth'))
      return
    try {
      setToken(result.token)
      setRefreshToken(result.refresh_token)
      const info = await getInfo()
      if (info && info.userID && info.userID !== 0) {
        setUserInfo(info)
        void reportDailyVisit()
        window.location.replace(router.resolve(redirectTarget()).href)
      }
    }
    catch {
      // 留在表单，交给密码登录
    }
  })
  onUnmounted(() => stopSsoLate())

  if (await tryAutoLogin()) {
    window.location.replace(router.resolve(redirectTarget()).href)
    return
  }
  const info = await ssoMode()
  if (info) {
    ssoManaged.value = info.mode !== 'disabled'
    if (info.mode === 'fallback')
      fallbackNotice.value = true
  }
})
</script>

<template>
  <FormContainer
    title="欢迎回来"
    :subtitle="fallbackNotice ? '统一身份服务暂不可用，已启用本地登录兜底' : '使用邮箱登录你的账号'"
    form-name="登录"
    :form-data="form"
    @submit-form="loginHandler"
  >
    <p v-if="modeError" class="auth-sso__error">
      {{ modeError }}
    </p>
    <label class="auth-row auth-check">
      <input v-model="rememberMe" type="checkbox" class="auth-check__input">
      <span class="auth-check__box" aria-hidden="true">
        <Icon class="auth-check__icon" icon="tabler:check" width="14" height="14" />
      </span>
      <span class="auth-check__text">记住我</span>
    </label>
    <p v-if="fallbackNotice" class="auth-sso__hint">
      统一身份服务暂时不可用，本次登录使用本地密码校验。恢复后将自动切回统一校验。
    </p>
    <div class="auth-links">
      <template v-if="ssoManaged">
        <a class="auth-link" :href="ssoRegisterUrl">注册账号</a>
        <span class="auth-links__sep" aria-hidden="true">·</span>
        <a class="auth-link" href="https://sso.ssemarket.cn/reset-password">忘记密码</a>
      </template>
      <template v-else>
        <router-link class="auth-link" to="/auth/register">
          注册账号
        </router-link>
        <span class="auth-links__sep" aria-hidden="true">·</span>
        <router-link class="auth-link" to="/auth/reset">
          忘记密码
        </router-link>
      </template>
    </div>
    <div class="auth-sso">
      <div class="auth-sso__divider">
        <span>或</span>
      </div>
      <button type="button" class="auth-sso__btn" @click="gotoSSOLogin">
        <Icon icon="tabler:key" width="20" height="20" aria-hidden="true" />
        <span>使用 UniSSO 登录</span>
      </button>
    </div>
  </FormContainer>
</template>

<style scoped lang="scss">
.auth-sso__hint {
  margin: 0.5rem 0 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--chat-text-secondary);
}

.auth-sso__error {
  margin: 0 0 0.5rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: #d9534f;
}

.auth-row {
  margin-top: 0.25rem;
}

.auth-check {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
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

.auth-check__input:focus-visible + .auth-check__box {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.auth-check__text {
  line-height: 1.4;
}

.auth-links {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
  margin-top: 0.875rem;
  font-size: 14px;
}

.auth-links__sep {
  color: var(--color-text-muted);
}

.auth-link {
  color: var(--color-link);
  text-decoration: none;
  font-weight: 500;
  transition: color 0.15s ease;
}

.auth-link:hover {
  color: var(--color-link-hover);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.auth-sso {
  margin-top: 0.25rem;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.auth-sso__divider {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  margin-top: 1.125rem;
  color: var(--color-text-muted);
  font-size: 12px;
}

.auth-sso__divider::before,
.auth-sso__divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--color-hr);
}

.auth-sso__btn {
  width: 100%;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 0.75rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--color-text);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.auth-sso__btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}
</style>
