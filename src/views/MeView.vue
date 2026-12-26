<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import type { AppRelease } from '@/utils/appRelease'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { fetchLatestAppRelease } from '@/api/appReleases'
import { getFrontendNovaEligibility } from '@/api/frontendApplication'
import { getSelfAllInfo, normalizeAllInfo } from '@/api/info/getInfo'
import { updateUserInfo, uploadAvatar } from '@/api/info/updateInfo'
import { ssoLogout } from '@/api/sso/sso'
import { confirmDialog } from '@/components/ConfirmDialog'
import { showMsg } from '@/components/MessageBox'
import { SettingsHero } from '@/components/settings'
import { useUserStore } from '@/store/userStore'
import { useXiaoxiLetterActivity } from '@/store/xiaoxiLetterActivity'
import { APP_PLATFORM_LABELS, APP_RELEASE_PLATFORM_ORDER } from '@/utils/appRelease'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { switchFrontendPackage } from '@/utils/frontendPackage'
import { levelClassHandler, levelExpHandler, titleNameHandler } from '@/utils/level'

const router = useRouter()
const { userInfo, setToken, setRefreshToken } = useUserStore()
const { active: xiaoxiLetterActive } = useXiaoxiLetterActivity()

const allInfo = ref<AllInfo>({
  avatarURL: '',
  ban: '',
  email: '',
  emailpush: false,
  intro: '',
  name: '',
  phone: '',
  punishnum: 0,
  score: 0,
  customTitle: '',
  userID: 0,
  hideProfilePosts: false,
})

const defaultAvatar = defaultAvatarFor(userInfo.userID)
const avatarSrc = ref(defaultAvatar)
const avatarUploading = ref(false)
const appRelease = ref<AppRelease | null>(null)
const novaEligible = ref(false)

const score = computed(() => allInfo.value.score ?? 0)
const expTarget = computed(() => {
  const n = Number.parseInt(levelExpHandler(score.value), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
})
const expPercent = computed(() =>
  Math.min(100, Math.round((score.value / expTarget.value) * 1000) / 10),
)
const levelLabel = computed(() =>
  titleNameHandler(score.value, allInfo.value.customTitle, allInfo.value.name),
)
const levelClass = computed(() => levelClassHandler(score.value))
const nextLevelLabel = computed(() =>
  titleNameHandler(Number.parseInt(levelExpHandler(score.value), 10), allInfo.value.customTitle, allInfo.value.name),
)
const profilePath = computed(() => `/user/${allInfo.value.userID || userInfo.userID}`)

watch(
  () => allInfo.value.avatarURL,
  (u) => {
    avatarSrc.value = (u && u.trim()) ? u : defaultAvatar
  },
  { immediate: true },
)

async function loadSelfInfo() {
  if (userInfo.userID <= 0)
    return
  try {
    allInfo.value = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
  }
  catch (e) {
    console.error(e)
  }
}

async function onUploadAvatar(e: Event) {
  const el = e.target as HTMLInputElement
  if (avatarUploading.value)
    return
  try {
    const file = el.files?.[0]
    if (!file)
      return
    avatarUploading.value = true
    const res = await uploadAvatar(file)
    if (!res?.data?.avatar_url)
      throw new Error('头像上传返回异常')
    allInfo.value.avatarURL = res.data.avatar_url
    const sync = await updateUserInfo(
      allInfo.value.avatarURL,
      allInfo.value.intro,
      allInfo.value.name,
      allInfo.value.userID,
      !!allInfo.value.hideProfilePosts,
    )
    if (sync == null)
      showMsg('头像已上传，但资料未同步')
  }
  catch (err) {
    console.error(err)
    showMsg('失败了:-(')
  }
  finally {
    avatarUploading.value = false
    if (el)
      el.value = ''
  }
}

function onAvatarError() {
  if (avatarSrc.value !== defaultAvatar)
    avatarSrc.value = defaultAvatar
}

function onEditProfile() {
  void router.push({ path: '/me/account', query: { focus: 'name' } })
}

function go(path: string) {
  void router.push(path)
}

// —— 快捷入口 ——
interface QuickItem {
  key: string
  label: string
  icon: string
  action: () => void
}

const quickItems = computed<QuickItem[]>(() => {
  const items: QuickItem[] = [
    { key: 'home', label: '我的主页', icon: 'tabler:user-circle', action: () => go(profilePath.value) },
    { key: 'save', label: '我的收藏', icon: 'tabler:bookmark', action: () => go('/save') },
    { key: 'history', label: '发帖历史', icon: 'tabler:history', action: () => go('/history') },
    { key: 'coin', label: '币中心', icon: 'tabler:coin', action: () => go('/coin') },
    { key: 'app', label: '下载 App', icon: 'tabler:device-mobile-down', action: () => go('/me/download') },
    { key: 'ranking', label: '排行榜', icon: 'tabler:chart-bar', action: () => go('/ranking') },
    { key: 'feedback', label: '反馈', icon: 'tabler:message-circle', action: () => go('/feedback') },
  ]
  if (xiaoxiLetterActive.value)
    items.push({ key: 'xiaoxi-letter', label: '新年信箱', icon: 'tabler:mail-heart', action: () => go('/xiaoxi-letter') })
  items.push(
    { key: 'mailbox', label: '信箱', icon: 'tabler:mailbox', action: () => go('/mailbox') },
    { key: 'appearance', label: '外观与皮肤', icon: 'tabler:palette', action: () => go('/me/appearance') },
  )
  return items
})

// —— 分组入口 ——
interface MenuItem {
  key: string
  label: string
  hint?: string
  value?: string
  icon: string
  action: () => void
}

const serviceItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = []
  if (novaEligible.value) {
    items.push({
      key: 'nova',
      label: '前往新版',
      hint: '切换到 Nova 新前端',
      icon: 'tabler:rocket',
      action: () => switchFrontendPackage('nova'),
    })
  }
  items.push(
    {
      key: 'appearance',
      label: '外观与皮肤',
      hint: '网站皮肤、全站背景、节日表情墙',
      icon: 'tabler:palette',
      action: () => go('/me/appearance'),
    },
    {
      key: 'recommend',
      label: '推荐流',
      hint: '默认 / 为你推荐 / 按时间',
      icon: 'tabler:sparkles',
      action: () => go('/me/recommend'),
    },
    {
      key: 'badges',
      label: '我的勋章',
      hint: '查看已获得的勋章与展示设置',
      icon: 'tabler:award',
      action: () => go('/me/badges'),
    },
    {
      key: 'download',
      label: '下载 App',
      hint: appRelease.value ? `${APP_RELEASE_PLATFORM_ORDER.filter(p => appRelease.value?.platforms[p]?.url).map(p => APP_PLATFORM_LABELS[p] ?? p).join(' / ')}` : 'Android / Windows / Linux',
      value: appRelease.value ? `v${appRelease.value.version}` : '',
      icon: 'tabler:download',
      action: () => go('/me/download'),
    },
  )
  return items
})

const accountItems: MenuItem[] = [
  {
    key: 'account',
    label: '账号资料',
    hint: '头像、用户名、个人简介、称号',
    icon: 'tabler:id-badge-2',
    action: () => go('/me/account'),
  },
  {
    key: 'security',
    label: '安全',
    hint: '修改密码、修改邮箱',
    icon: 'tabler:shield-lock',
    action: () => go('/me/security'),
  },
  {
    key: 'sso',
    label: 'UniSSO 绑定',
    hint: '使用 UniSSO 账号直接登录集市',
    icon: 'tabler:link',
    action: () => go('/me/sso'),
  },
  {
    key: 'general',
    label: '通用',
    hint: '邮箱推送、电脑端样式',
    icon: 'tabler:adjustments-horizontal',
    action: () => go('/me/general'),
  },
  {
    key: 'developer',
    label: '开发者',
    hint: '个人访问令牌（PAT）',
    icon: 'tabler:code',
    action: () => go('/me/developer'),
  },
]

async function logout() {
  if (!await confirmDialog({ message: '确定要退出登录吗？', confirmText: '退出登录', danger: true }))
    return
  await ssoLogout()
  localStorage.removeItem('userInfo')
  localStorage.removeItem('token')
  localStorage.removeItem('email')
  localStorage.removeItem('password')
  localStorage.removeItem('rememberMe')
  // 外观设置是账号级数据：退出时清掉本地镜像，避免下一个账号短暂继承
  localStorage.removeItem('sse-theme-prefs-v1')
  setToken('')
  setRefreshToken('')
  void router.push('/')
  window.location.reload()
}

onMounted(async () => {
  await loadSelfInfo()
  void getFrontendNovaEligibility()
    .then((eligibility) => {
      if (eligibility?.eligible)
        novaEligible.value = true
    })
    .catch(() => {})
  void fetchLatestAppRelease().then((release) => {
    if (release)
      appRelease.value = release
  })
})
</script>

<template>
  <div class="me-page">
    <SettingsHero
      :avatar-src="avatarSrc"
      :name="allInfo.name"
      :uid="allInfo.userID"
      :phone="allInfo.phone"
      :level-label="levelLabel"
      :level-class="levelClass"
      :exp-percent="expPercent"
      :score="score"
      :exp-target="expTarget"
      :next-level-label="nextLevelLabel"
      :coins="allInfo.coins"
      :uploading="avatarUploading"
      @upload-avatar="onUploadAvatar"
      @avatar-error="onAvatarError"
      @edit-profile="onEditProfile"
    />

    <!-- 常用功能九宫格 -->
    <section class="me-quick" aria-label="常用功能">
      <button
        v-for="item in quickItems"
        :key="item.key"
        type="button"
        class="me-quick__item"
        @click="item.action()"
      >
        <Icon :icon="item.icon" class="me-quick__icon" width="24" height="24" aria-hidden="true" />
        <span class="me-quick__label">{{ item.label }}</span>
      </button>
    </section>

    <!-- 服务与外观 -->
    <p class="me-section__title">
      服务与外观
    </p>
    <section class="me-list">
      <button
        v-for="item in serviceItems"
        :key="item.key"
        type="button"
        class="me-row"
        @click="item.action()"
      >
        <Icon :icon="item.icon" class="me-row__icon" width="20" height="20" aria-hidden="true" />
        <span class="me-row__text">
          <span class="me-row__label">{{ item.label }}</span>
          <span v-if="item.hint" class="me-row__hint">{{ item.hint }}</span>
        </span>
        <span v-if="item.value" class="me-row__value">{{ item.value }}</span>
        <Icon icon="tabler:chevron-right" class="me-row__arrow" width="17" height="17" aria-hidden="true" />
      </button>
    </section>

    <!-- 账号与设置 -->
    <p class="me-section__title">
      账号与设置
    </p>
    <section class="me-list">
      <button
        v-for="item in accountItems"
        :key="item.key"
        type="button"
        class="me-row"
        @click="item.action()"
      >
        <Icon :icon="item.icon" class="me-row__icon" width="20" height="20" aria-hidden="true" />
        <span class="me-row__text">
          <span class="me-row__label">{{ item.label }}</span>
          <span v-if="item.hint" class="me-row__hint">{{ item.hint }}</span>
        </span>
        <Icon icon="tabler:chevron-right" class="me-row__arrow" width="17" height="17" aria-hidden="true" />
      </button>
    </section>

    <button type="button" class="me-logout" @click="logout">
      退出登录
    </button>
  </div>
</template>

<style scoped lang="scss">
.me-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 14px 14px 2rem;
  box-sizing: border-box;
  min-height: 100%;
  color: var(--color-text);
  background: var(--color-bg);
}

.me-quick {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px 4px;
  margin-top: 12px;
  padding: 14px 6px 12px;
  background: var(--color-card);
  border-radius: var(--radius-lg);
  box-shadow: var(--color-card-shadow);

  &__item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 4px 2px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: background 0.15s ease;

    &:hover {
      background: var(--color-hover);
    }
  }

  &__icon {
    color: var(--color-text-secondary);
  }

  &__label {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.2;
    color: var(--color-text);
    white-space: nowrap;
  }
}

.me-section__title {
  margin: 16px 0 6px 4px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}

.me-list {
  background: var(--color-card);
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--color-card-shadow);
}

.me-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: none;
  border-bottom: 1px solid var(--color-border, var(--color-hr));
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--color-hover);
  }

  &__icon {
    flex: 0 0 auto;
    color: var(--color-text-secondary);
  }

  &__text {
    display: flex;
    min-width: 0;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 2px;
  }

  &__label {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.35;
    color: var(--color-text);
  }

  &__hint {
    font-size: 11px;
    line-height: 1.4;
    color: var(--color-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__value {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  &__arrow {
    flex: 0 0 auto;
    color: var(--color-text-muted);
  }
}

.me-logout {
  width: 100%;
  margin-top: 20px;
  padding: 12px;
  background: var(--color-card);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: var(--radius-lg);
  color: #ef4444;
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  box-shadow: var(--color-card-shadow);
  transition:
    background 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    background: rgba(239, 68, 68, 0.06);
    border-color: rgba(239, 68, 68, 0.55);
  }
}
</style>
