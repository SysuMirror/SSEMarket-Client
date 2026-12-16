<script setup lang="ts">
import type { Badge, MyBadges } from '@/api/badge/badge'
import type { AllInfo } from '@/api/info/getInfo'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeMount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { fetchMyBadges, fetchUserBadges, saveBadgePreferences } from '@/api/badge/badge'
import { getUserProfilePostNum, getUserProfilePosts } from '@/api/browse/getUserProfilePosts'
import { uploadPhoto } from '@/api/editPostAndComment/utils'
import { getInfoById, normalizeAllInfo } from '@/api/info/getInfo'
import { saveProfileBanner } from '@/api/info/updateInfo'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import NovaApplicationCard from '@/components/nova/NovaApplicationCard.vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import PostList from '@/components/PostList.vue'
import { primeWornBadge } from '@/composables/useWornBadge'
import { resolveAppDownloadOnline, triggerAppDownload } from '@/config/appDownload'
import { useUserStore } from '@/store/userStore'
import { compressImageFile, isRasterImageType } from '@/utils/compressImage'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelExpHandler, titleNameHandler } from '@/utils/level'
import { setWindowScrollY } from '@/utils/windowScroll'

const PAGE_SIZE = 15

const router = useRouter()
const route = useRoute()

const user = ref<AllInfo>()
const { userInfo } = useUserStore()

const profilePosts = ref<Post[]>([])
const profileOffset = ref(0)
const profileHasMore = ref(true)
const profileLoading = ref(false)
const profileTotal = ref(0)

const defaultAvatar = computed(() => defaultAvatarFor(user.value?.userID))

const showPostHistory = computed(() => {
  if (!user.value?.userID)
    return false
  if (userInfo.userID === user.value.userID)
    return true
  return !user.value.hideProfilePosts
})

const avatarSrc = computed(() => {
  const u = user.value?.avatarURL?.trim()
  return u || defaultAvatar.value
})

// —— 内容标签页：动态 / 勋章 ——
const activeTab = ref<'posts' | 'badges'>('posts')
type ProfileTab = 'posts' | 'badges'
const postsTabRef = ref<HTMLButtonElement | null>(null)
const badgesTabRef = ref<HTMLButtonElement | null>(null)

function focusTab(tab: ProfileTab) {
  activeTab.value = tab
  const el = tab === 'posts' ? postsTabRef.value : badgesTabRef.value
  el?.focus()
}

/** 标签栏键盘导航：左右方向键在两项间切换，Home / End 直达首尾。 */
function onTabKeydown(event: KeyboardEvent, current: ProfileTab) {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    focusTab(current === 'posts' ? 'badges' : 'posts')
  }
  else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    focusTab(event.key === 'Home' ? 'posts' : 'badges')
  }
}

const levelLabel = computed(() => {
  if (!user.value)
    return ''
  return titleNameHandler(user.value.score, user.value.customTitle, user.value.name)
})

const isSelf = computed(() => userInfo.userID === user.value?.userID)

// 币余额仅本人可见（后端只在本人查看时返回 coins）
const showCoins = computed(() => isSelf.value && user.value?.coins !== undefined)
const coinRulesOpen = ref(false)

// —— 主页栏板背景（主人上传/调不透明度，访客共用） ——
const bannerSettingsOpen = ref(false)
const bannerDraftUrl = ref('')
const bannerDraftOpacity = ref(100)
const bannerUploading = ref(false)
const bannerSaving = ref(false)
const bannerFileInput = ref<HTMLInputElement | null>(null)

const savedBannerUrl = computed(() => user.value?.profileBannerUrl?.trim() || '')

/** 弹窗打开时用草稿实时预览，关闭时用服务端保存值。 */
const bannerDisplayUrl = computed(() => (bannerSettingsOpen.value ? bannerDraftUrl.value.trim() : savedBannerUrl.value))

/** 0-1 的不透明度：弹窗里取草稿，外面取服务端值。 */
const bannerOpacity = computed(() => {
  const raw = bannerSettingsOpen.value
    ? bannerDraftOpacity.value
    : (user.value?.profileBannerOpacity ?? 100)
  return Math.min(100, Math.max(0, Math.round(raw))) / 100
})

/** 设置弹窗里的小预览仍用 background-image，比例固定由 CSS 控制。 */
const profileBannerStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = { opacity: String(bannerOpacity.value) }
  if (bannerDisplayUrl.value)
    style.backgroundImage = `url("${bannerDisplayUrl.value.replace(/"/g, '%22')}")`
  return style
})

/**
 * 页面栏板的高度不再写死 120px，而是跟着图片自身比例走。
 *
 * 原来的写法是固定 120px + background-size: cover：720 宽的页面里它是 6:1 的细条，
 * 3:2 的照片只有四分之一能露出来，剩下全被裁掉，底部还硬切到页面底色。
 *
 * 现在：
 *  - 比例收在 [1.5, 2.6]：1.5 覆盖 3:2 手机横图，2.6 覆盖常见宽幅；
 *  - 落在区间内时容器比例 == 图片比例，配合 object-fit: contain 零裁剪；图片自己铺满，没有留白；
 *  - 超出区间（竖图 / 超宽图）由同一张图的模糊放大版填满余量，既不裁主体也不出现空白。
 */
const BANNER_MIN_RATIO = 1.5
const BANNER_MAX_RATIO = 2.6
/** 比例未知时的兜底值：图片还没探测完先按 16:9 占位，避免先闪一条细边再撑开。 */
const BANNER_FALLBACK_RATIO = 16 / 9

/** 原始宽高比缓存：url -> ratio，来回切换不重复探测。 */
const bannerRatioCache = new Map<string, number>()
const bannerRatio = ref(0)

watch(bannerDisplayUrl, (url) => {
  if (!url) {
    bannerRatio.value = 0
    return
  }
  const cached = bannerRatioCache.get(url)
  if (cached) {
    bannerRatio.value = cached
    return
  }
  bannerRatio.value = 0
  const probe = new Image()
  probe.decoding = 'async'
  probe.onload = () => {
    const ratio = probe.naturalWidth / probe.naturalHeight
    if (!Number.isFinite(ratio) || ratio <= 0)
      return
    bannerRatioCache.set(url, ratio)
    // 探测期间可能已经换了图，只认当前这张
    if (bannerDisplayUrl.value === url)
      bannerRatio.value = ratio
  }
  probe.src = url
}, { immediate: true })

/** 页面栏板样式：不透明度 + 由图片比例推出的 aspect-ratio。 */
const profileBannerPageStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = { opacity: String(bannerOpacity.value) }
  if (!bannerDisplayUrl.value)
    return style
  const ratio = bannerRatio.value || BANNER_FALLBACK_RATIO
  const clamped = Math.min(BANNER_MAX_RATIO, Math.max(BANNER_MIN_RATIO, ratio))
  style.aspectRatio = String(Math.round(clamped * 1000) / 1000)
  return style
})

function openBannerSettings() {
  bannerDraftUrl.value = savedBannerUrl.value
  bannerDraftOpacity.value = Math.min(100, Math.max(0, Math.round(user.value?.profileBannerOpacity ?? 100)))
  bannerSettingsOpen.value = true
}

function closeBannerSettings() {
  if (bannerUploading.value || bannerSaving.value)
    return
  bannerSettingsOpen.value = false
}

async function onBannerFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file)
    return
  if (!isRasterImageType(file.type)) {
    showMsg('仅支持 JPG / PNG / GIF / WebP / HEIC 图片')
    input.value = ''
    return
  }
  if (file.size > 15 * 1024 * 1024) {
    showMsg('图片不能超过 15MB')
    input.value = ''
    return
  }
  bannerUploading.value = true
  try {
    // 上传前压缩，减少图床隧道传输时间。
    const prepared = await compressImageFile(file, { maxEdge: 1920, quality: 0.85 })
    const data = await uploadPhoto(prepared)
    const url = (data?.fileURL || '').trim()
    if (!/^https?:\/\//i.test(url)) {
      showMsg('上传成功但未拿到有效的图床地址，请重试')
      return
    }
    bannerDraftUrl.value = url
  }
  catch (e) {
    console.error('[profile] upload banner failed', e)
    showMsg('上传失败，请稍后重试')
  }
  finally {
    bannerUploading.value = false
    input.value = ''
  }
}

async function saveBannerSettings() {
  if (bannerSaving.value || bannerUploading.value)
    return
  bannerSaving.value = true
  try {
    const res = await saveProfileBanner(bannerDraftUrl.value.trim(), bannerDraftOpacity.value)
    if (!res.ok) {
      showMsg(res.msg || '保存失败')
      return
    }
    if (user.value) {
      user.value.profileBannerUrl = res.profileBannerUrl
      user.value.profileBannerOpacity = res.profileBannerOpacity
    }
    bannerSettingsOpen.value = false
    showMsg('主页背景已保存')
  }
  finally {
    bannerSaving.value = false
  }
}

// —— 勋章墙 ——
const myBadges = ref<MyBadges | null>(null)
const publicBadges = ref<MyBadges | null>(null)
const badgesLoading = ref(false)
const badgeManageOpen = ref(false)
const badgeSaving = ref(false)
const badgeDraftWorn = ref(0)
const badgeDraftProfile = ref<number[] | null>(null)

/** 本人：全部已获得；他人：服务端已按对方主页展示偏好过滤。 */
const ownedBadges = computed<Badge[]>(() =>
  isSelf.value
    ? (myBadges.value?.badges ?? [])
    : (publicBadges.value?.badges ?? []),
)

/** 主页勋章墙实际展示的勋章（本人也按自己的选择过滤，所见即所得）。 */
const displayedBadges = computed<Badge[]>(() => {
  const state = isSelf.value ? myBadges.value : publicBadges.value
  if (!state)
    return []
  if (!isSelf.value)
    return state.badges
  const selected = state.profileBadgeIds
  if (selected == null)
    return state.badges
  const keep = new Set(selected)
  return state.badges.filter(badge => keep.has(badge.badgeID))
})

function badgeToWorn(state: MyBadges, userID: number) {
  const badge = state.badges.find(b => b.badgeID === state.wornBadgeId)
  return badge
    ? { userID, badgeID: badge.badgeID, name: badge.name, imageURL: badge.imageURL }
    : null
}

async function loadBadges() {
  const id = user.value?.userID ?? 0
  if (id <= 0) {
    myBadges.value = null
    publicBadges.value = null
    return
  }
  badgesLoading.value = true
  try {
    if (isSelf.value) {
      myBadges.value = await fetchMyBadges()
      // 个人主页也是「对外」的一个入口：顺手刷新自己昵称旁的挂载缓存。
      if (myBadges.value)
        primeWornBadge(id, badgeToWorn(myBadges.value, id))
    }
    else {
      publicBadges.value = await fetchUserBadges(id)
    }
  }
  finally {
    badgesLoading.value = false
  }
}

function isProfileBadgeSelected(id: number): boolean {
  if (badgeDraftProfile.value === null)
    return true
  return badgeDraftProfile.value.includes(id)
}

function toggleProfileBadge(id: number) {
  if (badgeDraftProfile.value === null) {
    // 从「默认全部展示」里去掉这一枚。
    badgeDraftProfile.value = ownedBadges.value.map(b => b.badgeID).filter(x => x !== id)
    return
  }
  const next = new Set(badgeDraftProfile.value)
  if (next.has(id))
    next.delete(id)
  else
    next.add(id)
  badgeDraftProfile.value = [...next]
}

function selectAllProfileBadges() {
  badgeDraftProfile.value = null
}

function clearProfileBadges() {
  badgeDraftProfile.value = []
}

function openBadgeManager() {
  const state = myBadges.value
  badgeDraftWorn.value = state?.wornBadgeId ?? 0
  badgeDraftProfile.value = state?.profileBadgeIds == null ? null : [...state.profileBadgeIds]
  badgeManageOpen.value = true
}

function closeBadgeManager() {
  if (badgeSaving.value)
    return
  badgeManageOpen.value = false
}

async function saveBadgeSelection() {
  if (badgeSaving.value)
    return
  badgeSaving.value = true
  try {
    const res = await saveBadgePreferences({
      wornBadgeId: badgeDraftWorn.value,
      profileBadgeIds: badgeDraftProfile.value,
    })
    if (!res.ok || !res.data) {
      showMsg(res.msg || '保存失败')
      return
    }
    myBadges.value = res.data
    const id = user.value?.userID ?? 0
    primeWornBadge(id, badgeToWorn(res.data, id))
    badgeManageOpen.value = false
    showMsg('勋章展示已保存')
  }
  finally {
    badgeSaving.value = false
  }
}

watch(
  () => [user.value?.userID, isSelf.value] as const,
  () => {
    myBadges.value = null
    publicBadges.value = null
    if (badgeManageOpen.value)
      badgeManageOpen.value = false
    if (bannerSettingsOpen.value)
      bannerSettingsOpen.value = false
    void loadBadges()
  },
)

const expTarget = computed(() => {
  const s = user.value?.score ?? 0
  const n = Number.parseInt(levelExpHandler(s), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
})

const expPercent = computed(() => {
  const s = user.value?.score ?? 0
  return Math.min(100, Math.round((s / expTarget.value) * 1000) / 10)
})

const postsEmpty = computed(() => {
  return (
    showPostHistory.value
    && !profileLoading.value
    && profilePosts.value.length === 0
    && !profileHasMore.value
  )
})

async function fetchProfilePostTotal() {
  if (!user.value?.userID)
    return
  profileTotal.value = await getUserProfilePostNum(user.value.userID)
}

async function loadMoreProfilePosts() {
  if (!user.value?.userID || profileLoading.value || !profileHasMore.value)
    return
  if (!showPostHistory.value)
    return
  profileLoading.value = true
  const batch = await getUserProfilePosts({
    targetUserID: user.value.userID,
    limit: PAGE_SIZE,
    offset: profileOffset.value,
  })
  profilePosts.value.push(...batch)
  profileOffset.value += batch.length
  if (batch.length < PAGE_SIZE)
    profileHasMore.value = false
  else if (profileTotal.value > 0 && profilePosts.value.length >= profileTotal.value)
    profileHasMore.value = false
  profileLoading.value = false
}

async function resetAndLoadPosts() {
  profilePosts.value = []
  profileOffset.value = 0
  profileHasMore.value = true
  profileTotal.value = 0
  if (!user.value?.userID)
    return
  if (!showPostHistory.value)
    return
  await fetchProfilePostTotal()
  if (profileTotal.value === 0) {
    profileHasMore.value = false
    return
  }
  await loadMoreProfilePosts()
}

watch(
  () => [user.value?.userID, user.value?.hideProfilePosts, userInfo.userID] as const,
  () => {
    void resetAndLoadPosts()
  },
)

onBeforeMount(() => {
  const id = Number(route.params.id)
  getInfoById(id)
    .then((res) => {
      user.value = normalizeAllInfo(res)
    })
    .catch((error: { response?: { msg: string, code: number } }) => {
      if (error.response) {
        const res = error.response
        showMsg(`请求无效：${res.msg} (${res.code})`)
      }
      else {
        showMsg('请求无效')
      }
    })
})

watch(
  () => route.params.id,
  () => {
    void nextTick(() => setWindowScrollY(0))
  },
)

function navigateChat() {
  if (user.value && user.value.userID > 0) {
    router.push({ name: 'Messages', query: { tab: 'chat', user: String(user.value.userID) } })
  }
}

/** 手机端下 Android / 鸿蒙包，桌面端下 Windows 包；其余系统提示暂未提供。 */
async function handleDownloadApp() {
  const target = await resolveAppDownloadOnline()
  if (!target.supported) {
    showMsg(`暂未提供 ${target.label} 版 App，请继续使用网页版`, 'warning')
    return
  }
  if (!target.url) {
    showMsg('App 正在开发中，敬请期待')
    return
  }
  triggerAppDownload(target.url)
}

function onAvatarError(e: Event) {
  const el = e.target as HTMLImageElement
  if (el.src !== defaultAvatar.value)
    el.src = defaultAvatar.value
}

/** 点击 UID 复制到剪贴板（不安全上下文下给出手动复制提示）。 */
async function copyUid() {
  const uid = user.value?.userID
  if (!uid)
    return
  try {
    await navigator.clipboard.writeText(String(uid))
    showMsg('已复制 UID')
  }
  catch {
    showMsg('复制失败，请手动选择 UID')
  }
}
</script>

<template>
  <div v-if="user" class="profile-page">
    <!-- 主页头部卡片：banner + 身份信息 + 操作 -->
    <section class="profile-hero">
      <div class="profile-banner-wrap">
        <div
          class="profile-banner"
          :class="{ 'profile-banner--image': bannerDisplayUrl }"
          :style="profileBannerPageStyle"
        >
          <!-- 有图时：模糊底衬填满余量 + 主图 contain 完整显示 + 底部渐变接入卡片底色 -->
          <template v-if="bannerDisplayUrl">
            <img
              class="profile-banner__backdrop"
              :src="bannerDisplayUrl"
              alt=""
              aria-hidden="true"
              decoding="async"
            >
            <img
              class="profile-banner__photo"
              :src="bannerDisplayUrl"
              alt="主页背景"
              decoding="async"
            >
            <div class="profile-banner__fade" />
          </template>
        </div>
        <button
          v-if="isSelf"
          type="button"
          class="profile-banner__edit"
          @click="openBannerSettings"
        >
          <Icon icon="tabler:photo-edit" width="14" height="14" aria-hidden="true" />
          <span>设置背景</span>
        </button>
      </div>

      <div class="profile-hero__body">
        <div class="profile-hero__identity">
          <img
            class="profile-avatar"
            :src="avatarSrc"
            :alt="user.name || '头像'"
            loading="lazy"
            decoding="async"
            @error="onAvatarError"
          >
          <div class="profile-hero__text">
            <div class="profile-hero__name-row">
              <h1 class="profile-hero__name">
                {{ user.name || '未命名用户' }}
              </h1>
              <span class="profile-level" :class="levelClassHandler(user.score)">{{ levelLabel }}</span>
            </div>
            <p v-if="user.intro" class="profile-hero__intro">
              {{ user.intro }}
            </p>
          </div>
        </div>

        <div class="profile-hero__actions">
          <button v-if="!isSelf" type="button" class="profile-action-btn" @click="navigateChat">
            <Icon icon="tabler:message-circle" width="16" height="16" aria-hidden="true" />
            <span>发私信</span>
          </button>
          <button v-if="isSelf" type="button" class="profile-action-btn" @click="handleDownloadApp">
            <Icon icon="tabler:download" width="16" height="16" aria-hidden="true" />
            <span>下载 App</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 精简信息条：经验值 / 币 / UID -->
    <div class="profile-stats">
      <div class="profile-stat profile-stat--exp">
        <span class="profile-stat__label">
          <Icon icon="tabler:trophy" width="14" height="14" aria-hidden="true" />
          经验值
        </span>
        <div class="profile-stat__exp-line">
          <span class="profile-stat__value">{{ user.score ?? 0 }} / {{ expTarget }}</span>
          <div
            class="profile-exp-bar"
            role="progressbar"
            :aria-valuenow="expPercent"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="经验值进度"
          >
            <div class="profile-exp-bar__fill" :style="{ width: `${expPercent}%` }" />
          </div>
        </div>
      </div>

      <button
        v-if="showCoins"
        type="button"
        class="profile-stat profile-stat--action"
        title="查看币发放规则"
        @click="coinRulesOpen = true"
      >
        <span class="profile-stat__label">
          <Icon icon="tabler:coin" width="14" height="14" aria-hidden="true" />
          币
        </span>
        <span class="profile-stat__value-line">
          <span class="profile-stat__value profile-stat__value--coin">{{ user.coins }} 币</span>
          <Icon icon="tabler:chevron-right" class="profile-stat__icon" width="15" height="15" aria-hidden="true" />
        </span>
      </button>

      <button
        type="button"
        class="profile-stat profile-stat--action"
        :title="`复制 UID ${user.userID}`"
        @click="copyUid"
      >
        <span class="profile-stat__label">
          <Icon icon="tabler:id-badge-2" width="14" height="14" aria-hidden="true" />
          UID
        </span>
        <span class="profile-stat__value-line">
          <span class="profile-stat__value">{{ user.userID }}</span>
          <Icon icon="tabler:copy" class="profile-stat__icon" width="14" height="14" aria-hidden="true" />
        </span>
      </button>
    </div>

    <!-- Nova 新版申请（仅本人） -->
    <div v-if="isSelf" class="profile-nova">
      <NovaApplicationCard />
    </div>

    <!-- 内容标签页 -->
    <div class="profile-tabs" role="tablist" aria-label="个人主页内容">
      <button
        id="profile-tab-posts"
        ref="postsTabRef"
        type="button"
        role="tab"
        class="profile-tabs__tab"
        :class="{ 'profile-tabs__tab--active': activeTab === 'posts' }"
        :aria-selected="activeTab === 'posts'"
        aria-controls="profile-panel-posts"
        :tabindex="activeTab === 'posts' ? 0 : -1"
        @click="activeTab = 'posts'"
        @keydown="onTabKeydown($event, 'posts')"
      >
        <Icon icon="tabler:notes" width="16" height="16" aria-hidden="true" />
        <span>动态</span>
        <span v-if="showPostHistory && profileTotal > 0" class="profile-tabs__count">{{ profileTotal }}</span>
      </button>
      <button
        id="profile-tab-badges"
        ref="badgesTabRef"
        type="button"
        role="tab"
        class="profile-tabs__tab"
        :class="{ 'profile-tabs__tab--active': activeTab === 'badges' }"
        :aria-selected="activeTab === 'badges'"
        aria-controls="profile-panel-badges"
        :tabindex="activeTab === 'badges' ? 0 : -1"
        @click="activeTab = 'badges'"
        @keydown="onTabKeydown($event, 'badges')"
      >
        <Icon icon="tabler:award" width="16" height="16" aria-hidden="true" />
        <span>勋章</span>
        <span v-if="displayedBadges.length" class="profile-tabs__count">{{ displayedBadges.length }}</span>
      </button>
    </div>

    <!-- 动态面板 -->
    <section
      v-if="activeTab === 'posts'"
      id="profile-panel-posts"
      class="profile-panel"
      role="tabpanel"
      aria-labelledby="profile-tab-posts"
      tabindex="0"
    >
      <template v-if="showPostHistory">
        <div v-if="postsEmpty" class="profile-empty">
          <Icon icon="tabler:notes-off" width="36" height="36" aria-hidden="true" />
          <p>还没有帖子</p>
        </div>
        <div v-else class="profile-feed">
          <PostList
            :posts="profilePosts"
            post-type="post"
            :is-dense="true"
            :is-loading="profileLoading"
            :has-more="profileHasMore"
            @bottom="loadMoreProfilePosts"
          />
        </div>
      </template>

      <div v-else class="profile-hidden">
        <Icon icon="tabler:eye-off" width="32" height="32" aria-hidden="true" />
        <p class="profile-hidden__title">
          发帖记录已隐藏
        </p>
        <p class="profile-hidden__hint">
          该用户关闭了动态展示
        </p>
      </div>
    </section>

    <!-- 勋章面板 -->
    <section
      v-else
      id="profile-panel-badges"
      class="profile-panel profile-badges"
      role="tabpanel"
      aria-labelledby="profile-tab-badges"
      tabindex="0"
    >
      <div v-if="isSelf" class="profile-badges__toolbar">
        <span class="profile-badges__hint">主页勋章墙展示的勋章</span>
        <button
          type="button"
          class="profile-badges__manage"
          @click="openBadgeManager"
        >
          管理
        </button>
      </div>

      <PageSkeleton v-if="badgesLoading && !ownedBadges.length" variant="list" :count="2" />
      <div v-else-if="displayedBadges.length" class="profile-badges__grid">
        <div
          v-for="badge in displayedBadges"
          :key="badge.badgeID"
          class="profile-badges__item"
          :title="badge.description || badge.name"
        >
          <img class="profile-badges__img" :src="badge.imageURL" :alt="badge.name" loading="lazy">
          <span class="profile-badges__name">{{ badge.name }}</span>
        </div>
      </div>
      <p v-else class="profile-badges__empty">
        {{ ownedBadges.length ? '当前主页不展示勋章，点右侧「管理」调整' : (isSelf ? '还没有获得勋章' : '暂无勋章') }}
      </p>
    </section>

    <!-- 主页背景设置弹窗（Teleport 到 body：否则会被 .app-main 的 stacking context 压在底栏下面） -->
    <Teleport to="body">
      <div v-if="bannerSettingsOpen" class="profile-modal-mask" @click.self="closeBannerSettings">
        <section class="profile-modal profile-modal--banner" role="dialog" aria-modal="true" aria-label="设置主页背景">
          <header class="profile-modal__head">
            <div>
              <h2 class="profile-modal__title">
                主页背景
              </h2>
              <p class="profile-modal__hint">
                上传图床上图片；拖动不透明度时上方栏板实时预览，访客看到的是同一效果。
              </p>
            </div>
            <button type="button" class="profile-modal__close" aria-label="关闭" @click="closeBannerSettings">
              ×
            </button>
          </header>

          <div class="profile-modal__body">
            <div class="banner-modal__preview" :style="profileBannerStyle">
              <span v-if="!bannerDraftUrl">默认渐变背景</span>
            </div>

            <div class="banner-modal__actions">
              <button
                type="button"
                class="banner-modal__upload"
                :class="{ 'banner-modal__upload--busy': bannerUploading }"
                :disabled="bannerUploading || bannerSaving"
                @click="bannerFileInput?.click()"
              >
                <LoadingSpinner v-if="bannerUploading" :size="14" style="margin-right: 6px;" />
                {{ bannerUploading ? '上传中…' : (bannerDraftUrl ? '更换图片' : '上传图片') }}
              </button>
              <input
                ref="bannerFileInput"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                class="banner-modal__file"
                :disabled="bannerUploading || bannerSaving"
                @change="onBannerFileChange"
              >
              <button
                v-if="bannerDraftUrl"
                type="button"
                class="banner-modal__remove"
                :disabled="bannerUploading || bannerSaving"
                @click="bannerDraftUrl = ''"
              >
                移除图片
              </button>
            </div>

            <div class="banner-modal__opacity">
              <div class="banner-modal__opacity-head">
                <span>背景不透明度</span>
                <span class="banner-modal__opacity-value">{{ bannerDraftOpacity }}%</span>
              </div>
              <input
                v-model.number="bannerDraftOpacity"
                class="banner-modal__range"
                type="range"
                min="0"
                max="100"
                step="1"
                aria-label="主页背景不透明度"
                :disabled="bannerSaving"
              >
              <div class="banner-modal__scale">
                <span>越透明，越能看见全站背景</span>
                <span>100% 完全不透明</span>
              </div>
            </div>
            <p class="banner-modal__note">
              横图效果最好（3:2 ~ 2.6:1），图片会按原比例完整显示，不会裁掉主体；竖图两侧自动用模糊底衬补足。
              支持 JPG / PNG / WebP，≤15MB，上传后以图床绝对地址保存。
            </p>
          </div>

          <footer class="profile-modal__foot">
            <button
              type="button"
              class="profile-modal__btn"
              :disabled="bannerUploading || bannerSaving"
              @click="closeBannerSettings"
            >
              取消
            </button>
            <button
              type="button"
              class="profile-modal__btn profile-modal__btn--primary"
              :disabled="bannerUploading || bannerSaving"
              @click="saveBannerSettings"
            >
              {{ bannerSaving ? '保存中…' : '保存' }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- 勋章管理弹窗 -->
    <Teleport to="body">
      <div v-if="badgeManageOpen" class="profile-modal-mask" @click.self="closeBadgeManager">
        <section class="profile-modal profile-modal--badge" role="dialog" aria-modal="true" aria-label="管理我的勋章">
          <header class="profile-modal__head">
            <div>
              <h2 class="profile-modal__title">
                我的勋章
              </h2>
              <p class="profile-modal__hint">
                对外只挂 1 枚；主页可多选，默认全部展示。
              </p>
            </div>
            <button type="button" class="profile-modal__close" aria-label="关闭" @click="closeBadgeManager">
              ×
            </button>
          </header>

          <div v-if="ownedBadges.length" class="profile-modal__body">
            <section class="badge-modal__section">
              <div class="badge-modal__section-head">
                <h3>对外展示</h3>
                <button
                  type="button"
                  class="badge-modal__reset"
                  :class="{ 'badge-modal__reset--active': badgeDraftWorn === 0 }"
                  @click="badgeDraftWorn = 0"
                >
                  不挂
                </button>
              </div>
              <div class="badge-picker">
                <button
                  v-for="badge in ownedBadges"
                  :key="`worn-${badge.badgeID}`"
                  type="button"
                  class="badge-picker__item"
                  :class="{ 'badge-picker__item--selected': badgeDraftWorn === badge.badgeID }"
                  @click="badgeDraftWorn = badge.badgeID"
                >
                  <img class="badge-picker__img" :src="badge.imageURL" :alt="badge.name" loading="lazy">
                  <span class="badge-picker__name">{{ badge.name }}</span>
                  <span class="badge-picker__check" aria-hidden="true">✓</span>
                </button>
              </div>
            </section>

            <section class="badge-modal__section">
              <div class="badge-modal__section-head">
                <h3>主页勋章墙</h3>
                <div class="badge-modal__bulk">
                  <button
                    type="button"
                    class="badge-modal__reset"
                    :class="{ 'badge-modal__reset--active': badgeDraftProfile === null }"
                    @click="selectAllProfileBadges"
                  >
                    全部
                  </button>
                  <button
                    type="button"
                    class="badge-modal__reset"
                    :class="{ 'badge-modal__reset--active': badgeDraftProfile !== null && badgeDraftProfile.length === 0 }"
                    @click="clearProfileBadges"
                  >
                    不展示
                  </button>
                </div>
              </div>
              <div class="badge-picker">
                <button
                  v-for="badge in ownedBadges"
                  :key="`profile-${badge.badgeID}`"
                  type="button"
                  class="badge-picker__item"
                  :class="{ 'badge-picker__item--selected': isProfileBadgeSelected(badge.badgeID) }"
                  @click="toggleProfileBadge(badge.badgeID)"
                >
                  <img class="badge-picker__img" :src="badge.imageURL" :alt="badge.name" loading="lazy">
                  <span class="badge-picker__name">{{ badge.name }}</span>
                  <span class="badge-picker__check" aria-hidden="true">✓</span>
                </button>
              </div>
            </section>
          </div>
          <p v-else class="badge-modal__empty">
            还没有获得勋章
          </p>

          <footer class="profile-modal__foot">
            <button type="button" class="profile-modal__btn" :disabled="badgeSaving" @click="closeBadgeManager">
              取消
            </button>
            <button
              type="button"
              class="profile-modal__btn profile-modal__btn--primary"
              :disabled="badgeSaving"
              @click="saveBadgeSelection"
            >
              {{ badgeSaving ? '保存中…' : '保存' }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- 币发放规则弹窗 -->
    <Teleport to="body">
      <div v-if="coinRulesOpen" class="profile-modal-mask" @click.self="coinRulesOpen = false">
        <div class="coin-rules" role="dialog" aria-modal="true" aria-label="币发放规则">
          <h2 class="coin-rules__title">
            <Icon icon="tabler:coin" width="18" height="18" aria-hidden="true" />
            币发放规则
          </h2>
          <ul class="coin-rules__list">
            <li>每天进入网页 <strong>+1 币</strong>（一天一次）</li>
            <li>每天首次发帖 <strong>+1 币</strong></li>
            <li>当天阅读累计满 30 分钟 <strong>+1 币</strong></li>
            <li>当天更新写作满 4000 字 <strong>+1 币</strong></li>
            <li>收到评分：作者 <strong>+1 币</strong>（同一读者对同一本书只算一次）</li>
            <li>投币：每人对每个帖子 / 小说最多 2 币；每投 1 币自己 +10 主页经验</li>
            <li>帖子被投币：作者 <strong>+0.1 币 / 币</strong>（仅真实投币，不含旧投票折算）</li>
          </ul>
          <p class="coin-rules__note">
            币与小说的经验 / 积分是两条独立的线，不能互相兑换。
          </p>
          <div class="coin-rules__actions">
            <RouterLink class="coin-rules__link" to="/coin" @click="coinRulesOpen = false">
              去币中心看流水
            </RouterLink>
            <button type="button" class="coin-rules__close" @click="coinRulesOpen = false">
              关闭
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
.profile-page {
  width: 100%;
  max-width: 920px;
  margin: 0 auto;
  padding: 0 12px 2rem;
  box-sizing: border-box;
  min-height: 100%;
  color: var(--color-text);
  background: var(--color-bg);
}

/* —— 头部卡片：banner + 身份 + 操作 —— */
.profile-hero {
  position: relative;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl, 12px);
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow);
  overflow: hidden;
}

.profile-banner-wrap {
  position: relative;
}

.profile-banner {
  position: relative;
  width: 100%;
  /* 没设图时的兜底：维持原来的藏青渐变横条 */
  height: clamp(112px, 18vw, 176px);
  background: linear-gradient(135deg, var(--accent) 0%, #1e293b 100%);
  overflow: hidden;
  transition:
    opacity 0.2s ease,
    aspect-ratio 0.3s ease;
}

/* 有图时高度交给内联 aspect-ratio（按图片自身比例算），这里必须解除固定高度。 */
.profile-banner.profile-banner--image {
  height: auto;
}

/* 模糊底衬：同一张图放大虚化，填掉 contain 在两侧/上下留下的余量，避免「大片空白」 */
.profile-banner__backdrop {
  position: absolute;
  inset: -8%;
  width: 116%;
  height: 116%;
  object-fit: cover;
  filter: blur(26px) saturate(1.3) brightness(0.9);
  transform: scale(1.04);
  pointer-events: none;
}

/* 主图：contain 保证图片完整显示，绝不裁掉主体 */
.profile-banner__photo {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

/* 底部渐变：把图片和卡片底色缝合（--color-card），消除硬切边 */
.profile-banner__fade {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 56px;
  background: linear-gradient(to bottom, transparent, var(--color-card, #fff));
  pointer-events: none;
}

.profile-banner__edit {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: var(--radius-full, 999px);
  background: rgba(15, 23, 42, 0.45);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  transition:
    background 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    background: rgba(15, 23, 42, 0.65);
    border-color: rgba(255, 255, 255, 0.6);
    color: #fff;
  }

  &:active {
    transform: none;
  }
}

.profile-hero__body {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 0 20px 18px;
}

.profile-hero__identity {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  flex: 1;
  min-width: 0;
}

.profile-avatar {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  width: 88px;
  height: 88px;
  margin-top: -44px;
  border: 4px solid var(--color-card, #fff);
  border-radius: 50%;
  background: var(--color-bg);
  object-fit: cover;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
}

.profile-hero__text {
  min-width: 0;
  padding-top: 12px;
}

.profile-hero__name-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.profile-hero__name {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.3;
  color: var(--color-text);
  word-break: break-word;
}

.profile-level {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--radius-full, 999px);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.profile-hero__intro {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary, #475569);
  white-space: pre-wrap;
  word-break: break-word;
}

.profile-hero__actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 14px;
}

.profile-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: none;
  border-radius: var(--radius-full, 999px);
  background: var(--accent);
  color: var(--color-button, #fff);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--accent-hover);
    color: var(--color-button, #fff);
  }
}

/* —— 精简信息条：经验值 / 币 / UID —— */
.profile-stats {
  display: flex;
  align-items: stretch;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 12px;
  padding: 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl, 12px);
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow);
}

.profile-stat {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 4px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 8px 14px;
  border: none;
  border-radius: var(--radius-md, 8px);
  background: transparent;
  color: var(--color-text);
  font-family: inherit;
  font-weight: 500;
  text-align: left;
  line-height: 1.4;
  transition: background 0.15s ease;

  &--exp {
    flex: 1 1 220px;
  }

  &--action {
    cursor: pointer;

    &:hover {
      background: var(--color-hover);
      color: var(--color-text);
    }
  }
}

.profile-stat__label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.profile-stat__exp-line {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.profile-stat__value-line {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.profile-stat__value {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  &--coin {
    color: var(--color-level, #b45309);
  }
}

.profile-stat__icon {
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.profile-exp-bar {
  flex: 1 1 80px;
  min-width: 60px;
  height: 5px;
  border-radius: var(--radius-full, 999px);
  background: var(--color-border);
  overflow: hidden;
}

.profile-exp-bar__fill {
  height: 100%;
  border-radius: var(--radius-full, 999px);
  background: var(--accent);
  transition: width 0.3s ease;
}

/* —— Nova 申请卡片：贴合页面宽度，压缩留白 —— */
.profile-nova {
  margin-top: 12px;

  :deep(.nova-application-card) {
    max-width: 100%;
    margin: 0;
    padding: 14px 16px;
    border-radius: var(--radius-xl, 12px);
  }
}

/* —— 内容标签页 —— */
.profile-tabs {
  display: flex;
  gap: 4px;
  margin-top: 16px;
  border-bottom: 1px solid var(--color-border);
}

.profile-tabs__tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  border: none;
  border-radius: var(--radius-md, 8px) var(--radius-md, 8px) 0 0;
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  line-height: 1.4;
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &::after {
    content: '';
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: -1px;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background: var(--accent);
    transform: scaleX(0);
    transition: transform 0.18s ease;
  }

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:active {
    transform: none;
    opacity: 1;
  }

  &--active,
  &--active:hover {
    color: var(--accent);

    &::after {
      transform: scaleX(1);
    }
  }
}

.profile-tabs__count {
  padding: 1px 7px;
  border-radius: var(--radius-full, 999px);
  background: var(--color-hover);
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.profile-tabs__tab--active .profile-tabs__count {
  background: var(--accent-soft);
  color: var(--accent);
}

.profile-panel {
  margin-top: 12px;
}

.profile-panel:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-xl, 12px);
}

/* —— 动态列表 —— */
.profile-feed {
  :deep(.mx-a) {
    margin-left: 0 !important;
    margin-right: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
  }

  :deep(.my-2) {
    margin-top: 6px !important;
    margin-bottom: 6px !important;
  }

  :deep(.my-2:first-child) {
    margin-top: 0 !important;
  }

  :deep(.bottomDiv) {
    padding: 12px 0 6px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
}

.profile-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 2.5rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl, 12px);
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow);
  color: var(--color-text-muted);

  p {
    margin: 0;
    font-size: 14px;
  }
}

/* —— 隐藏动态 —— */
.profile-hidden {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2.5rem 1.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl, 12px);
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow);
  color: var(--color-text-muted);

  .profile-hidden__title {
    margin: 8px 0 4px;
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text);
  }

  .profile-hidden__hint {
    margin: 0;
    font-size: 13px;
    color: var(--color-text-muted);
  }
}

/* —— 勋章墙 —— */
.profile-badges {
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl, 12px);
  background: var(--color-card, #fff);
  box-shadow: var(--color-card-shadow);
}

.profile-badges__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.profile-badges__hint {
  font-size: 12px;
  color: var(--color-text-muted);
}

.profile-badges__manage {
  padding: 4px 12px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: var(--radius-full, 999px);
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.profile-badges__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
  gap: 10px 8px;
}

.profile-badges__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 8px 4px 6px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--accent) 5%, transparent);
  text-align: center;
}

.profile-badges__img {
  width: 64px;
  height: 64px;
  object-fit: contain;
  filter: drop-shadow(0 3px 5px rgba(30, 51, 92, 0.16));
}

.profile-badges__name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.35;
  color: var(--color-text-secondary, #475569);
  word-break: break-word;
}

.profile-badges__empty {
  margin: 0;
  padding: 18px 0 6px;
  font-size: 13px;
  color: var(--color-text-muted);
  text-align: center;
}

/* —— 弹窗通用外壳（主页背景 / 勋章管理共用） —— */
.profile-modal-mask {
  position: fixed;
  inset: 0;
  /* 移动端底部导航 z-index 2000；弹窗必须盖在它上面，否则保存按钮点不到。 */
  z-index: 7000;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  max-height: 100dvh;
  padding: 16px;
  background: rgba(15, 23, 42, 0.5);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.profile-modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 540px;
  max-height: min(88vh, 720px);
  max-height: min(88dvh, 720px);
  border-radius: 16px;
  background: var(--color-card, #fff);
  box-shadow: 0 18px 50px rgba(15, 23, 42, 0.28);
  overflow: hidden;

  &--banner {
    max-width: 480px;
  }
}

.profile-modal__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}

.profile-modal__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text);
}

.profile-modal__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--color-text-muted);
}

.profile-modal__close {
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 22px;
  line-height: 1;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    background: var(--color-border, rgba(71, 85, 105, 0.12));
    color: var(--color-text);
  }
}

.profile-modal__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  padding: 14px 18px;
}

.profile-modal__foot {
  flex-shrink: 0;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px calc(16px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
}

.profile-modal__btn {
  padding: 8px 18px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: 9px;
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    border-color: var(--color-border-strong, rgba(71, 85, 105, 0.2));
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }

  &--primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--color-button, #fff);

    &:not(:disabled):hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      color: var(--color-button, #fff);
    }
  }
}

/* —— 主页背景设置弹窗内容 —— */
.banner-modal__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 96px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--accent) 0%, #1e293b 100%);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  overflow: hidden;
  transition: opacity 0.15s ease;
}

.banner-modal__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.banner-modal__upload {
  display: inline-flex;
  font-family: inherit;
  align-items: center;
  justify-content: center;
  padding: 7px 16px;
  border: 1px solid var(--accent);
  border-radius: 9px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
    color: var(--accent);
  }

  &--busy {
    opacity: 0.65;
    pointer-events: none;
  }
}

.banner-modal__file {
  /* 不用 display:none：部分 iOS 会拒绝 programmatic click 隐藏的 file input */
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}

.banner-modal__remove {
  padding: 7px 14px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.2));
  border-radius: 9px;
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    border-color: var(--color-error, #ef4444);
    background: transparent;
    color: var(--color-error, #ef4444);
  }
}

.banner-modal__opacity {
  margin-top: 16px;
}

.banner-modal__opacity-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text);
}

.banner-modal__opacity-value {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.banner-modal__range {
  width: 100%;
  margin: 10px 0 2px;
  accent-color: var(--accent);
  cursor: pointer;
}

.banner-modal__scale {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 11px;
  color: var(--color-text-muted);
}

.banner-modal__note {
  margin: 12px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--accent-soft);
  font-size: 12px;
  line-height: 1.55;
  color: var(--color-text-secondary, #475569);
}

/* —— 勋章管理弹窗内容 —— */
.badge-modal__section + .badge-modal__section {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--color-border, rgba(71, 85, 105, 0.16));
}

.badge-modal__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;

  h3 {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    color: var(--color-text);
  }
}

.badge-modal__bulk {
  display: flex;
  gap: 6px;
}

.badge-modal__reset {
  padding: 3px 10px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: var(--radius-full, 999px);
  background: transparent;
  color: var(--color-text-secondary, #475569);
  font-size: 11px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    border-color: var(--accent);
    background: transparent;
    color: var(--accent);
  }

  &--active {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.badge-picker {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 8px;
}

.badge-picker__item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 6px 7px;
  border: 1.5px solid var(--color-border, rgba(71, 85, 105, 0.16));
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease,
    transform 0.15s ease;

  &:hover {
    border-color: color-mix(in srgb, var(--accent) 55%, transparent);
    background: var(--accent-soft);
  }

  &:active {
    transform: scale(0.98);
  }

  &--selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
}

.badge-picker__img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}

.badge-picker__name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.3;
  color: var(--color-text-secondary, #475569);
  text-align: center;
  word-break: break-word;
}

.badge-picker__check {
  position: absolute;
  top: 5px;
  right: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--color-button, #fff);
  font-size: 10px;
  font-weight: 700;
  opacity: 0;
  transform: scale(0.7);
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.badge-picker__item--selected .badge-picker__check {
  opacity: 1;
  transform: scale(1);
}

.badge-modal__empty {
  margin: 0;
  padding: 28px 18px;
  font-size: 13px;
  color: var(--color-text-muted);
  text-align: center;
}

/* —— 币规则弹窗 —— */
.coin-rules {
  width: 100%;
  max-width: 420px;
  padding: 16px;
  border-radius: var(--radius-lg, 8px);
  background: var(--color-card, #fff);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.18);
}

.coin-rules__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 800;
  color: var(--color-text, #1e293b);
}

.coin-rules__list {
  margin: 0;
  padding: 0 0 0 18px;
  font-size: 13px;
  line-height: 1.9;
  color: var(--color-text, #1e293b);

  strong {
    color: var(--color-level, #b45309);
  }
}

.coin-rules__note {
  margin: 10px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--accent-soft, rgba(44, 61, 86, 0.08));
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-secondary, #475569);
}

.coin-rules__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
}

.coin-rules__link {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.coin-rules__close {
  padding: 7px 18px;
  border: 1px solid var(--color-border, rgba(71, 85, 105, 0.12));
  border-radius: var(--radius-md, 8px);
  background: var(--color-card, #fff);
  color: var(--color-text-secondary, #475569);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;

  &:hover {
    background: var(--accent-soft, rgba(44, 61, 86, 0.05));
    color: var(--color-text);
  }
}

/* 暗色模式：徽章投影加深一点，避免亮底阴影发灰 */
body.dark-mode .profile-badges__img {
  filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.35));
}

@media screen and (max-width: 768px) {
  .profile-page {
    padding: 0 10px 1.5rem;
  }

  .profile-hero__body {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 0 14px 14px;
  }

  .profile-hero__identity {
    gap: 12px;
  }

  .profile-avatar {
    width: 72px;
    height: 72px;
    margin-top: -32px;
    border-width: 3px;
  }

  .profile-hero__text {
    padding-top: 8px;
  }

  .profile-hero__name {
    font-size: 1.125rem;
  }

  .profile-hero__intro {
    margin-top: 4px;
  }

  .profile-hero__actions {
    align-self: flex-start;
    padding-top: 0;
  }

  .profile-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 10px;
    padding: 10px 12px;
  }

  .profile-stat {
    padding: 4px 0;
  }

  .profile-stat--exp {
    grid-column: 1 / -1;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border);
    border-radius: 0;
  }

  .profile-tabs {
    margin-top: 12px;
  }

  .profile-tabs__tab {
    padding: 9px 12px;
    font-size: 13px;
  }

  .profile-badges {
    padding: 12px;
  }

  .profile-modal-mask {
    align-items: flex-end;
    padding: 10px;
  }

  .profile-modal {
    max-height: calc(100dvh - 20px);
    border-radius: 16px 16px 12px 12px;
  }

  .badge-picker {
    grid-template-columns: repeat(auto-fill, minmax(82px, 1fr));
  }
}

@media screen and (max-width: 480px) {
  .profile-banner__fade {
    height: 44px;
  }

  .profile-banner__edit {
    top: 8px;
    right: 10px;
    padding: 4px 10px;
    font-size: 11px;
  }

  .profile-badges__grid {
    grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
    gap: 8px 6px;
  }

  .profile-badges__img {
    width: 56px;
    height: 56px;
  }
}
</style>
