<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AdminApiError, adminLogin, adminSsoTry, getAdminInfo } from '@/api/admin'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import { safeAdminRedirect } from '@/utils/adminAccess'
import '@/assets/admin.css'

const route = useRoute()
const router = useRouter()
const { token, setSession, setAdmin, clearSession } = useAdminAuthStore()
const email = ref('ssemarket@163.com')
const password = ref('')
const loading = ref(false)
const checking = ref(true)
const error = ref('')
const redirectTo = computed(() => safeAdminRedirect(route.query.redirect))
const baseUrl = import.meta.env.BASE_URL
const brandLogoUrl = `${import.meta.env.BASE_URL}android-chrome-512x512.png`

async function finishLogin(result: { token: string, admin: Parameters<typeof setSession>[1] }) {
  setSession(result.token, result.admin)
  showMsg('管理台登录成功', 'success')
  await router.replace(redirectTo.value)
}

async function silentLogin() {
  checking.value = true
  try {
    if (token.value) {
      try {
        const info = await getAdminInfo()
        setAdmin(info.admin)
        await router.replace(redirectTo.value)
        return
      }
      catch (error) {
        if (!(error instanceof AdminApiError) || (error.status !== 401 && error.code !== 401)) {
          await router.replace(redirectTo.value)
          return
        }
        clearSession()
      }
    }

    try {
      const result = await adminSsoTry()
      await finishLogin(result)
    }
    catch {
      // 没有共享会话是正常情况，保留邮箱密码表单。
    }
  }
  finally {
    checking.value = false
  }
}

async function submit() {
  if (loading.value)
    return
  error.value = ''
  if (!email.value.trim() || !password.value) {
    error.value = '请填写邮箱和密码'
    return
  }
  loading.value = true
  try {
    const result = await adminLogin(email.value, password.value)
    await finishLogin(result)
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '登录失败，请稍后重试'
  }
  finally {
    loading.value = false
  }
}

onMounted(silentLogin)
</script>

<template>
  <div class="admin-auth-page">
    <div class="admin-auth-card">
      <aside class="admin-auth-aside">
        <div>
          <div class="admin-auth-brand">
            <span class="admin-brand-mark"><img :src="brandLogoUrl" alt="软工集市"></span>
            <span>SSE Market · Admin</span>
          </div>
          <h1>让社区运营更清晰、更可控。</h1>
          <p>独立管理台会话，基于 UniSSO 与管理员白名单准入。用户登录态不会被复用为管理权限。</p>
        </div>
        <div class="admin-auth-aside__meta">
          <span>功能开关</span>
          <span>体验灰度</span>
          <span>审计追踪</span>
        </div>
      </aside>

      <section class="admin-auth-form-wrap">
        <h2>登录管理台</h2>
        <p>使用学院统一身份认证账号登录。若浏览器已有共享会话，将尝试自动进入。</p>

        <div v-if="checking" class="admin-auth-status">
          <LoadingSpinner :size="15" />
          正在检查共享登录会话…
        </div>

        <form class="admin-auth-form" @submit.prevent="submit">
          <label class="admin-field">
            <span>邮箱</span>
            <input
              v-model="email"
              class="admin-input"
              type="email"
              name="username"
              autocomplete="username"
              placeholder="name@example.edu.cn"
              required
            >
          </label>
          <label class="admin-field">
            <span>密码</span>
            <input
              v-model="password"
              class="admin-input"
              type="password"
              name="password"
              autocomplete="current-password"
              placeholder="统一身份认证密码"
              required
            >
          </label>
          <div v-if="error" class="admin-auth-error" role="alert">
            {{ error }}
          </div>
          <button type="submit" class="admin-btn admin-btn--primary" :disabled="loading || checking">
            <LoadingSpinner v-if="loading" :size="15" />
            {{ loading ? '正在登录…' : '登录管理台' }}
          </button>
        </form>

        <a class="admin-auth-back" :href="baseUrl">← 返回 SSE Market</a>
      </section>
    </div>
  </div>
</template>
