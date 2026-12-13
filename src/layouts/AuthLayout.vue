<script setup lang="ts">
import { onUnmounted, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/store/userStore'

const route = useRoute()
const router = useRouter()

const { isLogin } = useUserStore()

const stop = watchEffect(() => {
  if (isLogin.value) {
    const query = route.query
    if (!query || !('redirect' in query)) {
      router.push('/')
    }
    let redirect = query.redirect as string || '/'
    const otherParams = new URLSearchParams()
    for (const key in query) {
      if (key === 'redirect')
        continue
      const value = query[key] as string
      otherParams.append(key, value)
    }
    if (otherParams.toString()) {
      const separator = redirect.includes('?') ? '&' : '?'
      redirect += separator + otherParams.toString()
    }
    router.push(redirect)
  }
},
)
onUnmounted(() => {
  stop()
})
</script>

<template>
  <div class="auth-shell">
    <div class="auth-shell__inner">
      <header class="auth-shell__brand">
        <img src="/favicon-32x32.png" alt="" class="auth-shell__logo" aria-hidden="true">
        <span class="auth-shell__name">SSE MARKET</span>
      </header>
      <router-view />
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 移动端顶对齐 + 安全区：避免 flex 垂直居中 + 100svh 在移动浏览器里把底部按钮顶到工具栏后方且无法滚动到位 */
.auth-shell {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  min-height: 100svh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: max(1.25rem, env(safe-area-inset-top, 0px)) 1rem max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem));
  background: var(--color-bg);
  box-sizing: border-box;
}

/* PC 大屏垂直居中：卡片落在视口中部，不再堆在上半部 */
@media screen and (min-width: 769px) and (min-height: 720px) {
  .auth-shell {
    align-items: center;
    padding-top: 2rem;
  }
}

/* 极淡的品牌色顶部光晕装饰：仅用 token，随明暗模式自动适配 */
.auth-shell::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(460px 280px at 20% -80px, var(--accent-soft), transparent 70%),
    radial-gradient(460px 280px at 80% -80px, var(--accent-soft), transparent 70%);
  pointer-events: none;
}

.auth-shell__inner {
  position: relative;
  width: 100%;
  max-width: 28rem;
  flex-shrink: 0;
}

/* 品牌区：logo + 字标，居中于卡片上方 */
.auth-shell__brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 8px 0 20px;
}

.auth-shell__logo {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-md);
  object-fit: contain;
}

.auth-shell__name {
  font-size: 21px;
  font-weight: 800;
  letter-spacing: 1px;
  color: var(--accent);
}
</style>
