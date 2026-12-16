<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import type { AppPlatform } from '@/utils/appPlatform'
import type { AppRelease } from '@/utils/appRelease'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { fetchLatestAppRelease } from '@/api/appReleases'
import { getSelfAllInfo, normalizeAllInfo } from '@/api/info/getInfo'
import { updateUserInfo, uploadAvatar } from '@/api/info/updateInfo'
import { ssoLogout } from '@/api/sso/sso'
import { confirmDialog } from '@/components/ConfirmDialog'
import { showMsg } from '@/components/MessageBox'
import { SettingsHero } from '@/components/settings'
import { triggerAppDownload } from '@/config/appDownload'
import { useUserStore } from '@/store/userStore'
import { detectAppPlatform } from '@/utils/appPlatform'
import { APP_PLATFORM_LABELS, APP_RELEASE_PLATFORM_ORDER, formatBytes } from '@/utils/appRelease'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelExpHandler, titleNameHandler } from '@/utils/level'

const router = useRouter()
const { userInfo, setToken, setRefreshToken } = useUserStore()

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
  void router.push({ path: '/options', query: { section: 'account' } })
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

const quickItems = computed<QuickItem[]>(() => [
  { key: 'home', label: '我的主页', icon: 'tabler:user-circle', action: () => go(profilePath.value) },
  { key: 'save', label: '我的收藏', icon: 'tabler:bookmark', action: () => go('/save') },
  { key: 'history', label: '发帖历史', icon: 'tabler:history', action: () => go('/history') },
  { key: 'coin', label: '币中心', icon: 'tabler:coin', action: () => go('/coin') },
  { key: 'app', label: '下载 App', icon: 'tabler:device-mobile-down', action: () => openDownloadSheet() },
  { key: 'ranking', label: '排行榜', icon: 'tabler:chart-bar', action: () => go('/ranking') },
  { key: 'feedback', label: '反馈', icon: 'tabler:message-circle', action: () => go('/feedback') },
  { key: 'settings', label: '设置', icon: 'tabler:settings', action: () => go('/options') },
])

// —— 分组入口 ——
interface MenuItem {
  key: string
  label: string
  hint?: string
  value?: string
  icon: string
  action: () => void
}

function gotoSection(section: string) {
  void router.push({ path: '/options', query: { section } })
}

const serviceItems = computed<MenuItem[]>(() => [
  {
    key: 'appearance',
    label: '外观与皮肤',
    hint: '网站皮肤、全站背景、节日表情墙',
    icon: 'tabler:palette',
    action: () => gotoSection('appearance'),
  },
  {
    key: 'recommend',
    label: '推荐流',
    hint: '默认 / 为你推荐 / 按时间',
    icon: 'tabler:sparkles',
    action: () => gotoSection('recommend'),
  },
  {
    key: 'badges',
    label: '我的勋章',
    hint: '查看已获得的勋章与展示设置',
    icon: 'tabler:award',
    action: () => go(profilePath.value),
  },
  {
    key: 'download',
    label: '下载 App',
    hint: appRelease.value ? `${APP_RELEASE_PLATFORM_ORDER.filter(p => appRelease.value?.platforms[p]?.url).map(p => APP_PLATFORM_LABELS[p] ?? p).join(' / ')}` : 'Android / Windows / Linux',
    value: appRelease.value ? `v${appRelease.value.version}` : '',
    icon: 'tabler:download',
    action: () => openDownloadSheet(),
  },
])

const accountItems: MenuItem[] = [
  {
    key: 'account',
    label: '账号资料',
    hint: '头像、用户名、个人简介、称号',
    icon: 'tabler:id-badge-2',
    action: () => gotoSection('account'),
  },
  {
    key: 'security',
    label: '安全',
    hint: '修改密码、修改邮箱',
    icon: 'tabler:shield-lock',
    action: () => gotoSection('security'),
  },
  {
    key: 'sso',
    label: 'UniSSO 绑定',
    hint: '使用 UniSSO 账号直接登录集市',
    icon: 'tabler:link',
    action: () => gotoSection('sso'),
  },
  {
    key: 'general',
    label: '通用',
    hint: '邮箱推送、电脑端样式',
    icon: 'tabler:adjustments-horizontal',
    action: () => gotoSection('general'),
  },
  {
    key: 'developer',
    label: '开发者',
    hint: '个人访问令牌（PAT）',
    icon: 'tabler:code',
    action: () => gotoSection('developer'),
  },
]

// —— 下载 App 弹层 ——
const downloadOpen = ref(false)
const currentAppPlatform = detectAppPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0).platform

const downloadRows = computed(() => {
  const release = appRelease.value
  if (!release)
    return []
  return APP_RELEASE_PLATFORM_ORDER
    .filter(platform => !!release.platforms[platform]?.url)
    .map((platform) => {
      const p = release.platforms[platform]!
      const hint = [formatBytes(p.size), p.publishedAt || release.publishedAt].filter(Boolean).join(' · ')
      return {
        platform,
        label: `${APP_PLATFORM_LABELS[platform] ?? platform}${platform === currentAppPlatform ? '（当前设备）' : ''}`,
        value: `v${p.version || release.version}`,
        hint,
      }
    })
})

async function openDownloadSheet() {
  if (!appRelease.value)
    appRelease.value = await fetchLatestAppRelease()
  if (!appRelease.value || !downloadRows.value.length) {
    showMsg('暂未获取到可用安装包，请稍后再试', 'warning')
    return
  }
  downloadOpen.value = true
}

function downloadPlatform(platform: AppPlatform) {
  const url = appRelease.value?.platforms[platform]?.url
  if (!url) {
    showMsg(`暂未提供 ${APP_PLATFORM_LABELS[platform] ?? platform} 版安装包`, 'warning')
    return
  }
  downloadOpen.value = false
  triggerAppDownload(url)
}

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
  await nextTick()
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

    <!-- 下载 App 弹层 -->
    <Teleport to="body">
      <div v-if="downloadOpen" class="me-sheet-mask" @click.self="downloadOpen = false">
        <section class="me-sheet" role="dialog" aria-modal="true" aria-label="下载 App">
          <header class="me-sheet__head">
            <div>
              <h2 class="me-sheet__title">
                下载软工集市 App
              </h2>
              <p class="me-sheet__sub">
                <template v-if="appRelease">
                  最新版本 v{{ appRelease.version }} · 发布于 {{ appRelease.publishedAt }}
                </template>
              </p>
            </div>
            <button type="button" class="me-sheet__close" aria-label="关闭" @click="downloadOpen = false">
              <Icon icon="tabler:x" width="18" height="18" aria-hidden="true" />
            </button>
          </header>
          <div class="me-sheet__rows">
            <button
              v-for="row in downloadRows"
              :key="row.platform"
              type="button"
              class="me-sheet__row"
              @click="downloadPlatform(row.platform)"
            >
              <Icon icon="tabler:download" class="me-sheet__row-icon" width="18" height="18" aria-hidden="true" />
              <span class="me-row__text">
                <span class="me-row__label">{{ row.label }}</span>
                <span class="me-row__hint">{{ row.hint }}</span>
              </span>
              <span class="me-row__value">{{ row.value }}</span>
            </button>
          </div>
          <p v-if="appRelease?.notes.length" class="me-sheet__notes">
            {{ appRelease.notes.join('；') }}
          </p>
        </section>
      </div>
    </Teleport>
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

/* —— 下载 App 弹层 —— */
.me-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 2600;
  display: grid;
  place-items: end center;
  background: rgba(15, 23, 42, 0.45);
}

.me-sheet {
  width: 100%;
  max-width: 480px;
  max-height: 82vh;
  overflow-y: auto;
  padding: 16px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  background: var(--color-card);
  border-radius: 18px 18px 0 0;
  color: var(--color-text);
  box-shadow: 0 -8px 30px rgba(15, 23, 42, 0.18);

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 0 4px 10px;
  }

  &__title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }

  &__sub {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--color-text-muted);
  }

  &__close {
    display: grid;
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: var(--color-hover);
    color: var(--color-text-secondary);
    cursor: pointer;
  }

  &__rows {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--color-bg);
  }

  &__row {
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

    &:last-child {
      border-bottom: none;
    }

    &:hover {
      background: var(--color-hover);
    }
  }

  &__row-icon {
    flex: 0 0 auto;
    color: var(--color-text-secondary);
  }

  &__notes {
    margin: 12px 4px 0;
    font-size: 12px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }
}

@media (min-width: 768px) {
  .me-sheet-mask {
    place-items: center;
  }

  .me-sheet {
    border-radius: 16px;
  }
}
</style>
