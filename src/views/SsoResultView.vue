<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { reportDailyVisit } from '@/api/coin/coin'
import { getInfo } from '@/api/info/getInfo'
import { ssoExchange } from '@/api/sso/sso'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const route = useRoute()
const router = useRouter()
const { setToken, setRefreshToken, setUserInfo } = useUserStore()
const ready = ref(false)

const errorTexts: Record<string, string> = {
  state: '登录状态已过期或已使用，请重新发起统一登录',
  exchange: '统一登录服务暂时不可用，请稍后重试',
  conflict: '该统一身份已绑定其他集市账号',
  internal: '该账号没有软件工程学院内部权限，无法登录集市',
}

function redirectTarget(): string {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  if (!(redirect.startsWith('/') && !redirect.startsWith('//')))
    return '/'
  const otherParams = new URLSearchParams()
  for (const key in route.query) {
    if (key === 'redirect' || key === 'error')
      continue
    const value = route.query[key]
    if (typeof value === 'string' && value)
      otherParams.append(key, value)
  }
  if (!otherParams.toString())
    return redirect
  return `${redirect}${redirect.includes('?') ? '&' : '?'}${otherParams.toString()}`
}

async function enterMarket(token: string, refreshToken: string, bound: boolean) {
  localStorage.setItem('rememberMe', 'true')
  setToken(token)
  setRefreshToken(refreshToken)
  const info = await getInfo()
  setUserInfo(info)
  void reportDailyVisit()
  if (bound)
    showMsg('SSO 绑定成功')
  // SSO 兑换会种下共享 Cookie，必须整页回跳才能让 nginx 重新选择前端包。
  window.location.replace(router.resolve(redirectTarget()).href)
}

onMounted(async () => {
  const ticket = typeof route.query.ticket === 'string' ? route.query.ticket : ''
  const error = typeof route.query.error === 'string' ? route.query.error : ''

  if (error) {
    showMsg(errorTexts[error] ?? '统一登录失败，请重试')
    router.replace({ path: '/auth/login', query: { error } })
    ready.value = true
    return
  }
  if (!ticket) {
    router.replace('/auth/login')
    ready.value = true
    return
  }

  const result = await ssoExchange(ticket)
  if (!result) {
    showMsg('登录凭证无效或已过期，请重新发起统一登录')
    router.replace({ path: '/auth/login', query: { manual: '1' } })
    ready.value = true
    return
  }

  if (result.type === 'bind_needed') {
    router.replace({
      path: '/auth/sso/bind',
      query: {
        ticket,
        sso_email: result.sso_email ?? '',
        sso_username: result.sso_username ?? '',
      },
    })
    ready.value = true
    return
  }

  if (result.token && result.refresh_token) {
    await enterMarket(result.token, result.refresh_token, result.type === 'bound')
  }
  else {
    showMsg('统一登录失败，请重试')
    router.replace({ path: '/auth/login', query: { manual: '1' } })
  }
  ready.value = true
})
</script>

<template>
  <div class="sso-result">
    <div class="sso-result__card">
      <Icon
        icon="tabler:loader-2"
        width="36"
        height="36"
        class="sso-result__icon"
        aria-hidden="true"
      />
      <p class="sso-result__text">
        正在处理 SSO 登录结果…
      </p>
      <router-link to="/auth/login" class="sso-result__back">
        返回登录
      </router-link>
    </div>
  </div>
</template>

<style scoped lang="scss">
.sso-result {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}

/* 结果卡：与表单卡同一套内容卡规范 */
.sso-result__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  box-sizing: border-box;
  padding: 2.25rem 1.5rem;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  text-align: center;
}

.sso-result__icon {
  color: var(--accent);
  animation: sso-result-spin 1s linear infinite;
}

@keyframes sso-result-spin {
  to {
    transform: rotate(360deg);
  }
}

.sso-result__text {
  margin: 0.875rem 0 0;
  font-size: 14px;
  color: var(--color-text-secondary);
}

/* 兜底入口：凭证交换卡住时可手动返回登录 */
.sso-result__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1.25rem;
  padding: 8px 20px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: background 0.15s ease;

  &:hover {
    background: var(--color-hover);
  }
}
</style>
