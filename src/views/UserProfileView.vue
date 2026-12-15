<script setup lang="ts">
import type { Badge, MyBadges } from '@/api/badge/badge'
import type { AllInfo } from '@/api/info/getInfo'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeMount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchUserBadges } from '@/api/badge/badge'
import { getUserProfilePostNum, getUserProfilePosts } from '@/api/browse/getUserProfilePosts'
import { getInfoById, normalizeAllInfo } from '@/api/info/getInfo'
import { showMsg } from '@/components/MessageBox'
import BlockButton from '@/components/nova/BlockButton.vue'
import NovaApplicationCard from '@/components/nova/NovaApplicationCard.vue'
import PostList from '@/components/PostList.vue'
import UserIdentityIcon from '@/components/UserIdentityIcon.vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'
import { resolveAppDownload, triggerAppDownload } from '@/config/appDownload'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelExpHandler, levelNameHandler } from '@/utils/level'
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

const { isBlocked } = useBlockedUsers()

const defaultAvatar = computed(() => defaultAvatarFor(user.value?.userID))
const blockedProfile = computed(() => isBlocked(user.value?.userID))

const showPostHistory = computed(() => {
  if (!user.value?.userID || blockedProfile.value)
    return false
  if (userInfo.userID === user.value.userID)
    return true
  return !user.value.hideProfilePosts
})

const avatarSrc = computed(() => {
  const u = user.value?.avatarURL?.trim()
  return u || defaultAvatar.value
})

const levelLabel = computed(() => {
  if (!user.value)
    return ''
  return levelNameHandler(user.value.score)
})

const isSelf = computed(() => userInfo.userID === user.value?.userID)

const showCoins = computed(() => isSelf.value && user.value?.coins !== undefined)
const profileBannerUrl = computed(() => user.value?.profileBannerUrl?.trim() || '')
const profileBannerStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {}
  if (!profileBannerUrl.value)
    return style
  const opacity = Math.min(100, Math.max(0, Math.round(user.value?.profileBannerOpacity ?? 100))) / 100
  style.backgroundImage = `url("${profileBannerUrl.value.replace(/"/g, '%22')}")`
  style.opacity = String(opacity)
  return style
})

const badges = ref<MyBadges | null>(null)
const displayedBadges = computed<Badge[]>(() => {
  const all = badges.value?.badges ?? []
  const selected = badges.value?.profileBadgeIds
  if (selected === null || selected === undefined)
    return all
  return all.filter(badge => selected.includes(badge.badgeID))
})

async function loadBadges() {
  if (!user.value?.userID)
    return
  badges.value = await fetchUserBadges(user.value.userID).catch(() => null)
}

function handleDownloadApp() {
  const target = resolveAppDownload()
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

/** 身份角标：本人取登录态；他人主页取 getInfo 返回的 identity（学生/空则无角标） */
const profileIdentity = computed(() => (isSelf.value ? userInfo.identity : (user.value?.identity ?? '')))

/** 元信息行的身份徽标文案（教师/组织），无身份数据时不展示 */
const identityBadgeText = computed(() => {
  if (profileIdentity.value === 'teacher')
    return '教师'
  if (profileIdentity.value === 'organization')
    return '组织'
  return ''
})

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

const postsSectionTitle = computed(() => {
  if (isSelf.value)
    return '我的动态'
  return 'TA 的动态'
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
      void loadBadges()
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

function onAvatarError(e: Event) {
  const el = e.target as HTMLImageElement
  if (el.src !== defaultAvatar.value)
    el.src = defaultAvatar.value
}
</script>

<template>
  <div v-if="user" class="profile-page">
    <div v-if="profileBannerUrl" class="profile-banner" :style="profileBannerStyle" aria-hidden="true" />
    <!-- 头部 hero：通栏白底无卡框。上排横排——80px 大头像（身份角标）+ 昵称/等级胶囊 + 简介，动作收在右侧 -->
    <section class="profile-hero">
      <div class="profile-hero__main">
        <div class="profile-hero__avatar-box">
          <img
            class="profile-hero__avatar"
            :src="avatarSrc"
            :alt="user.name || '头像'"
            loading="lazy"
            @error="onAvatarError"
          >
          <UserIdentityIcon :identity="profileIdentity" />
        </div>

        <div class="profile-hero__info">
          <div class="profile-hero__name-row">
            <h1 class="profile-hero__name">
              {{ user.name || '未命名用户' }}
            </h1>
            <span class="profile-hero__level" :class="levelClassHandler(user.score)">{{ levelLabel }}</span>
          </div>
          <p v-if="user.intro" class="profile-hero__intro">
            {{ user.intro }}
          </p>
        </div>

        <!-- 操作行：私信等动作胶囊化，收在 hero 右上，不与信息混排 -->
        <div class="profile-hero__actions">
          <button v-if="!isSelf" type="button" class="profile-hero__chat" @click="navigateChat">
            <Icon icon="tabler:message-circle" width="16" height="16" aria-hidden="true" />
            <span>发私信</span>
          </button>
          <BlockButton
            v-if="!isSelf && user.userID"
            :user-id="user.userID"
            :user-name="user.name"
          />
          <button v-else type="button" class="profile-hero__chat" @click="handleDownloadApp">
            <Icon icon="tabler:download" width="16" height="16" aria-hidden="true" />
            <span>下载 App</span>
          </button>
        </div>
      </div>

      <!-- 下沿弱化元信息行：UID、经验进度（160px 小进度条）、身份徽标，项间留缝分隔 -->
      <div class="profile-hero__meta">
        <span class="profile-hero__meta-item">UID {{ user.userID }}</span>
        <span v-if="showCoins" class="profile-hero__meta-item">
          <Icon icon="tabler:coin" width="13" height="13" aria-hidden="true" />
          {{ user.coins }} 币
        </span>
        <span class="profile-hero__exp">
          <span class="profile-hero__meta-item">经验 {{ user.score ?? 0 }}/{{ expTarget }}</span>
          <span
            class="profile-hero__exp-bar"
            role="progressbar"
            :aria-valuenow="expPercent"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span class="profile-hero__exp-fill" :style="{ width: `${expPercent}%` }" />
          </span>
        </span>
        <span v-if="identityBadgeText" class="profile-hero__id-badge">{{ identityBadgeText }}</span>
      </div>
    </section>

    <NovaApplicationCard v-if="isSelf" />

    <section v-if="displayedBadges.length" class="profile-badges">
      <header class="profile-badges__head">
        <h2 class="profile-badges__title">
          <Icon icon="tabler:award" width="18" height="18" aria-hidden="true" />
          勋章墙
          <span class="profile-badges__count">{{ displayedBadges.length }}</span>
        </h2>
      </header>
      <div class="profile-badges__grid">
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
    </section>

    <!-- 动态列表：标题 + 数量 chip，瀑布流/管理列表交由 PostList 渲染 -->
    <section v-if="showPostHistory" class="profile-posts">
      <header class="profile-posts__head">
        <h2 class="profile-posts__title">
          {{ postsSectionTitle }}
        </h2>
        <span v-if="profileTotal > 0" class="profile-posts__count">{{ profileTotal }} 条</span>
      </header>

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
    </section>

    <section v-else-if="blockedProfile" class="profile-hidden">
      <Icon icon="tabler:user-off" width="32" height="32" aria-hidden="true" />
      <p class="profile-hidden__title">
        已屏蔽该用户
      </p>
      <p class="profile-hidden__hint">
        解除屏蔽后可以再次查看对方的动态
      </p>
    </section>

    <section v-else class="profile-hidden">
      <Icon icon="tabler:eye-off" width="32" height="32" aria-hidden="true" />
      <p class="profile-hidden__title">
        发帖记录已隐藏
      </p>
      <p class="profile-hidden__hint">
        该用户关闭了动态展示
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.profile-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 0 2rem;
  box-sizing: border-box;
  min-height: 100%;
  color: var(--color-text);
  background: var(--color-bg);
}

.profile-banner {
  min-height: 132px;
  border-radius: 14px;
  background-position: center;
  background-size: cover;
  box-shadow: inset 0 -40px 60px rgba(15, 23, 42, 0.14);
}

.profile-badges {
  margin-bottom: 16px;
  padding: 16px;
  border-radius: 14px;
  background: var(--color-card);
}

.profile-badges__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.profile-badges__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 15px;
}

.profile-badges__count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
}

.profile-badges__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 12px;
}

.profile-badges__item {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  text-align: center;
}

.profile-badges__img {
  width: 54px;
  height: 54px;
  object-fit: contain;
}

.profile-badges__name {
  overflow: hidden;
  max-width: 100%;
  color: var(--color-text-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* —— 头部 hero：通栏白底（无卡片边框/阴影），内容直接坐在色带上 —— */
.profile-hero {
  margin-bottom: 16px;
  padding: 20px 16px 16px;
  background: var(--color-card);
}

.profile-hero__main {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.profile-hero__avatar-box {
  position: relative;
  flex-shrink: 0;
  width: 80px;
  height: 80px;
}

.profile-hero__avatar {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  /* 占位底 + 发丝描边走 token，亮暗自适应 */
  background: var(--color-skeleton);
  box-shadow: 0 0 0 1px var(--color-border);
}

.profile-hero__info {
  flex: 1;
  min-width: 0;
  padding-top: 4px;
}

.profile-hero__name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.profile-hero__name {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.25;
  color: var(--color-text);
  word-break: break-word;
}

/* 等级徽章：主色软底胶囊，缀在昵称后 */
.profile-hero__level {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
}

.profile-hero__intro {
  display: -webkit-box;
  margin: 6px 0 0;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* —— hero 右侧操作：胶囊按钮，不与信息混排 —— */
.profile-hero__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
}

.profile-hero__chat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  padding: 7px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }

  &:active {
    transform: scale(0.97);
  }
}

/* —— 下沿弱化元信息行 —— */
.profile-hero__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 14px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.profile-hero__meta-item {
  font-variant-numeric: tabular-nums;
}

/* 经验/等级进度：收成 160px 小进度条，窄屏允许收缩 */
.profile-hero__exp {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.profile-hero__exp-bar {
  display: inline-block;
  flex: 0 1 160px;
  min-width: 88px;
  height: 4px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  overflow: hidden;
}

.profile-hero__exp-fill {
  display: block;
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  transition: width 0.3s ease;
}

/* 身份徽标：中性 pill */
.profile-hero__id-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-tag-text);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.6;
}

/* —— 动态区 —— */
.profile-posts {
  padding: 0 12px;
}

.profile-posts__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 4px 10px;
}

.profile-posts__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text);
}

.profile-posts__count {
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-tag-text);
  font-size: 12px;
  font-weight: 500;
}

.profile-feed {
  /* 卡片占满栏宽（抵消通用卡容器的水平居中） */
  :deep(.mx-a) {
    margin-left: 0 !important;
    margin-right: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
  }

  /* 管理操作收敛：hover 才浮现的毛玻璃胶囊，钉在卡片右上（触屏常显） */
  :deep(.post-card__dense-toolbar) {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 4;
    margin-bottom: 0;
    padding: 2px 4px;
    border-radius: var(--radius-full);
    background: var(--color-nav-bg);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
  }

  :deep(.post-card--dense:hover .post-card__dense-toolbar),
  :deep(.post-card--dense:focus-within .post-card__dense-toolbar) {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none) {
    :deep(.post-card__dense-toolbar) {
      opacity: 1;
      pointer-events: auto;
    }
  }

  /* 统计排印收紧：与标题左对齐，取消通栏均匀拉伸与分割线 */
  :deep(.basic-info__stats) {
    justify-content: flex-start;
    margin-top: 10px;
    padding-top: 0;
    border-top: none;
  }

  :deep(.basic-info__stats-group) {
    flex: 0 1 auto;
    justify-content: flex-start;
    gap: 16px;
  }
}

/* 空态：居中 tabler 图标 + 一句话 */
.profile-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 3rem 1rem;
  color: var(--color-text-muted);

  p {
    margin: 0;
    font-size: 14px;
  }
}

/* —— 动态已隐藏 —— */
.profile-hidden {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2.5rem 1.5rem;
  margin: 0 12px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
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

/* 触控目标不低于 40px：hero 动作胶囊移动端加高（原实测约 32px，偏小） */
@media screen and (max-width: 768px) {
  .profile-hero__chat {
    min-height: 40px;
  }
}

@media screen and (max-width: 480px) {
  .profile-hero {
    padding: 16px 14px 14px;
  }

  .profile-hero__avatar-box {
    width: 64px;
    height: 64px;
  }

  .profile-hero__name {
    font-size: 20px;
  }

  .profile-hero__chat {
    padding: 6px 11px;
    font-size: 12px;
  }
}
</style>
