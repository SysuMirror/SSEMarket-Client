<script setup lang="ts">
import type { CustomFormData } from '@/composables/FormExam'

import { Icon } from '@iconify/vue'
import { ref } from 'vue'

import { getInfo } from '@/api/info/getInfo'
import { userLogin } from '@/api/LoginAndRegister/login'
import { ssoLoginURL } from '@/api/sso/sso'
import FormContainer from '@/components/FormContainer.vue'
import { showMsg } from '@/components/MessageBox'

import { useUserStore } from '@/store/userStore'

const { setToken, setRefreshToken, setUserInfo } = useUserStore()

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
    if (email && password) {
      const result = await userLogin(email, password)
      if (!result) {
        showMsg('登录失败', 'error')
        return
      }
      if (rememberMe.value) {
        localStorage.setItem('rememberMe', 'true')
      }
      else {
        localStorage.removeItem('rememberMe')
      }
      setToken(result.token)
      setRefreshToken(result.refresh_token)
      const info = await getInfo()
      setUserInfo(info)
    }
  }
  catch (error) {
    console.error('登录失败', error)
    showMsg('登录失败', 'error')
  }
}

function gotoSSOLogin() {
  window.location.href = ssoLoginURL()
}
</script>

<template>
  <FormContainer
    title="欢迎回来"
    subtitle="使用邮箱登录你的账号"
    form-name="登录"
    :form-data="form"
    @submit-form="loginHandler"
  >
    <label class="auth-row auth-check">
      <!-- 原生 input 仍承载 v-model，仅视觉隐藏；勾选框为纯展示的自定义样式 -->
      <input v-model="rememberMe" type="checkbox" class="auth-check__input">
      <span class="auth-check__box" aria-hidden="true">
        <Icon class="auth-check__icon" icon="tabler:check" width="14" height="14" />
      </span>
      <span class="auth-check__text">记住我</span>
    </label>
    <div class="auth-links">
      <router-link class="auth-link" to="/auth/register">
        注册账号
      </router-link>
      <span class="auth-links__sep" aria-hidden="true">·</span>
      <router-link class="auth-link" to="/auth/reset">
        忘记密码
      </router-link>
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
.auth-row {
  margin-top: 0.25rem;
}

/* 记住我：自定义勾选框（原生 input 视觉隐藏但保留可聚焦与 v-model 语义） */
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

/* 注册 / 找回密码链接 */
.auth-links {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.35rem 0.5rem;
  margin-top: 0.875rem;
  font-size: 14px;
}

.auth-links__sep {
  color: var(--color-text-muted);
  user-select: none;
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

/* SSO 分隔线 + 描边按钮（与主登录钮形成主次层级，hover 泛主色） */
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

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--color-hr);
  }
}

.auth-sso__btn {
  width: 100%;
  height: 42px;
  margin-top: 0.875rem;
  gap: 8px;
  border: 1px solid var(--color-border-strong);
  background: transparent;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 500;

  &:hover:not(:disabled) {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
}
</style>
