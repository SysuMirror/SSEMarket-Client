<script setup lang="ts">
import type { OAuth2Info } from '@/api/oauth2/oauth2'
import { Icon } from '@iconify/vue'
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSelfAllInfo } from '@/api/info/getInfo'
import { authorizeOAuth2App, checkOAuth2App } from '@/api/oauth2/oauth2'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'

const route = useRoute()
const router = useRouter()
const { isLogin, userInfo } = useUserStore()

// OAuth2参数
const oauth2Params = ref<OAuth2Info>({
  app_id: '',
  redirect_uri: '',
  response_type: '',
  scope: '',
  state: '',
})

// Oauth2应用信息
const appInfo = ref({
  app_name: '',
  app_icon: '',
  description: '',
})

const loading = ref(false)
const checking = ref(true)
const error = ref('')

// 用户基本信息
const userBasicInfo = ref({
  avatarURL: '',
  name: '',
  intro: '',
  email: '',
})

// 目前权限只做了read_basic，注意这里改后端也要对应改
const scopeDescriptions: Record<string, string> = {
  read_basic: '访问您在集市的头像、用户名等基本信息',
}

/**
 * 从URL参数中获取OAuth2参数
 */
function getOAuth2Params() {
  const query = route.query

  // 检查必需参数
  const requiredParams = ['appid', 'redirect_uri', 'scope', 'response_type']
  const missingParams = requiredParams.filter(param => !query[param])

  if (missingParams.length > 0) {
    error.value = `缺少必需参数: ${missingParams.join(', ')}`
    checking.value = false
    return false
  }

  oauth2Params.value = {
    app_id: query.appid as string,
    redirect_uri: query.redirect_uri as string,
    response_type: query.response_type as string,
    scope: query.scope as string,
    state: query.state as string || '',
  }

  if (oauth2Params.value.scope !== 'read_basic') {
    error.value = '暂不支持'
    checking.value = false
    return false
  }

  return true
}

/**
 * 检查应用信息
 */
async function checkAppInfo() {
  try {
    const info = await checkOAuth2App(oauth2Params.value.app_id)
    appInfo.value = info
    checking.value = false
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '获取应用信息失败'
    checking.value = false
  }
}

/**
 * 获取用户基本信息
 */
async function fetchuserBasicInfo() {
  try {
    const detailInfo = await getSelfAllInfo(userInfo.userID)
    userBasicInfo.value = {
      avatarURL: detailInfo.avatarURL,
      name: detailInfo.name,
      intro: detailInfo.intro,
      email: detailInfo.email,
    }
  }
  catch (err) {
    console.error('获取用户基本信息出错:', err)
    userBasicInfo.value = {
      avatarURL: userInfo.avatarURL,
      name: userInfo.name,
      intro: '',
      email: userInfo.email,
    }
  }
}

/**
 * 处理授权
 */
async function handleAuthorize() {
  if (loading.value)
    return

  loading.value = true

  try {
    const result = await authorizeOAuth2App(oauth2Params.value)

    // 跳转到重定向URL
    window.location.href = result.redirect_url
  }
  catch (err) {
    loading.value = false
    showMsg(err instanceof Error ? err.message : '授权失败')
  }
}

/**
 * 取消授权
 */
function cancelAuthorize() {
  // 暂先返回三方界面
  let ref = ''
  if (document.referrer.length > 0)
    ref = document.referrer
  try {
    if (ref.length === 0 && opener && opener.location && opener.location.href && opener.location.href.length > 0)
      ref = opener.location.href
  }
  catch {
    showMsg('无法获取来源页面URL，将返回首页')
  }

  window.location.href = ref
}

const defaultAvatar = defaultAvatarFor(userInfo.userID)
const oauthUserAvatarSrc = ref(defaultAvatar)

watch(
  () => userBasicInfo.value.avatarURL,
  (u) => {
    oauthUserAvatarSrc.value = (u && u.trim()) ? u : defaultAvatar
  },
  { immediate: true },
)

function onOAuthUserAvatarError() {
  if (oauthUserAvatarSrc.value !== defaultAvatar)
    oauthUserAvatarSrc.value = defaultAvatar
}

onMounted(async () => {
  // 检查用户是否已登录
  if (!isLogin.value) {
    const currentUrl = window.location.href
    router.push(`/auth/login?redirect=${encodeURIComponent(currentUrl)}`)
    return
  }

  if (getOAuth2Params()) {
    await Promise.all([
      checkAppInfo(),
      fetchuserBasicInfo(),
    ])
  }
})
</script>

<template>
  <div class="connect-page" :class="{ 'connect-page--center': checking || error }">
    <!-- 加载状态 -->
    <div v-if="checking" class="connect-page__tip">
      正在验证应用信息...
    </div>

    <!-- 错误状态 -->
    <div v-else-if="error" class="connect-card connect-card--narrow connect-error">
      <Icon icon="tabler:alert-triangle" width="34" height="34" class="connect-error__icon" aria-hidden="true" />
      <div class="connect-error__title">
        授权过程出错
      </div>
      <div class="connect-error__desc">
        {{ error }}
      </div>
      <button type="button" class="connect-btn connect-btn--primary" @click="router.push('/')">
        返回首页
      </button>
    </div>

    <!-- 授权界面 -->
    <div v-else class="connect-card">
      <div class="connect-card__apps">
        <img :src="appInfo.app_icon" alt="" class="connect-card__app-icon">
        <span class="connect-card__link-line">
          <Icon icon="tabler:plug-connected" width="18" height="18" aria-hidden="true" />
        </span>
        <img src="/apple-touch-icon.png" alt="SSE MARKET" class="connect-card__app-icon">
      </div>

      <h1 class="connect-card__title">
        授权给 {{ appInfo.app_name }}
      </h1>

      <p v-if="appInfo.description" class="connect-card__desc">
        {{ appInfo.description }}
      </p>

      <!-- 权限说明 -->
      <div class="connect-scope">
        <div class="connect-scope__head">
          <strong>{{ appInfo.app_name }}</strong> 希望：
        </div>
        <div class="connect-scope__text">
          {{ scopeDescriptions[oauth2Params.scope] || '访问您的信息' }}
        </div>
      </div>

      <!-- 用户基本信息卡片 -->
      <div v-if="oauth2Params.scope === 'read_basic'" class="connect-user">
        <img
          :src="oauthUserAvatarSrc"
          alt=""
          class="connect-user__avatar"
          @error="onOAuthUserAvatarError"
        >
        <div class="connect-user__meta">
          <div class="connect-user__name">
            {{ userBasicInfo.name || '未设置昵称' }}
          </div>
          <div v-if="userBasicInfo.intro" class="connect-user__intro">
            {{ userBasicInfo.intro }}
          </div>
          <div class="connect-user__email">
            {{ userBasicInfo.email }}
          </div>
        </div>
      </div>

      <!-- 授权按钮 -->
      <div class="connect-actions">
        <button
          type="button"
          :disabled="loading"
          class="connect-btn connect-btn--primary"
          @click="handleAuthorize"
        >
          {{ loading ? '授权中...' : '允许' }}
        </button>
        <button
          type="button"
          class="connect-btn connect-btn--ghost"
          @click="cancelAuthorize"
        >
          取消
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.connect-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  min-height: 100vh;
  padding: 96px 16px 48px;
  box-sizing: border-box;
  background: var(--color-bg);
  color: var(--color-text);
}

.connect-page--center {
  justify-content: center;
  padding-top: 16px;
}

.connect-card {
  width: 100%;
  max-width: 420px;
  box-sizing: border-box;
  padding: 28px 24px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
}

.connect-card--narrow {
  max-width: 360px;
  text-align: center;
}

.connect-card__apps {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}

.connect-card__app-icon {
  width: 60px;
  height: 60px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  object-fit: cover;
  background: var(--color-tag-bg);
}

.connect-card__link-line {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-muted);
}

.connect-card__title {
  margin: 18px 0 0;
  text-align: center;
  font-size: 20px;
  font-weight: 700;
}

.connect-card__desc {
  margin: 8px 0 0;
  text-align: center;
  font-size: 14px;
  color: var(--color-text-secondary);
}

.connect-scope {
  margin-top: 18px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
}

.connect-scope__head {
  margin-bottom: 4px;
  font-size: 14px;
  color: var(--color-text);
}

.connect-scope__text {
  font-size: 14px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.connect-user {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
}

.connect-user__avatar {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: var(--radius-full);
  object-fit: cover;
}

.connect-user__meta {
  min-width: 0;
  flex: 1;
}

.connect-user__name {
  font-size: 15px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.connect-user__intro {
  margin-top: 2px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.connect-user__email {
  margin-top: 2px;
  font-size: 13px;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.connect-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 22px;
}

.connect-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 46px;
  margin: 0;
  border-radius: var(--radius-full);
  font-size: 16px;
  font-weight: 600;
}

.connect-btn--primary {
  background: var(--color-primary);
  color: var(--color-button);

  &:hover {
    background: var(--accent-hover);
  }
}

.connect-btn--ghost {
  background: transparent;
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.connect-page__tip {
  font-size: 14px;
  color: var(--color-text-secondary);
}

.connect-error__icon {
  color: var(--color-error);
}

.connect-error__title {
  margin-top: 10px;
  font-size: 17px;
  font-weight: 700;
}

.connect-error__desc {
  margin: 8px 0 20px;
  font-size: 14px;
  color: var(--color-text-secondary);
}
</style>
