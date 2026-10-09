<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeMount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getUserProfilePostNum, getUserProfilePosts } from '@/api/browse/getUserProfilePosts'
import { getInfoById, normalizeAllInfo } from '@/api/info/getInfo'
import { showMsg } from '@/components/MessageBox'
import PostList from '@/components/PostList.vue'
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

const levelLabel = computed(() => {
  if (!user.value)
    return ''
  return levelNameHandler(user.value.score)
})

const isSelf = computed(() => userInfo.userID === user.value?.userID)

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
    <!-- 资料卡：头像 + 昵称 + 等级 + 操作，信息行用极淡分割线分组 -->
    <section class="profile-card">
      <div class="profile-card__head">
        <img
          class="profile-card__avatar"
          :src="avatarSrc"
          :alt="user.name || '头像'"
          loading="lazy"
          @error="onAvatarError"
        >
        <div class="profile-card__id">
          <h1 class="profile-card__name">
            {{ user.name || '未命名用户' }}
          </h1>
          <div class="profile-card__badges">
            <span class="profile-badge" :class="levelClassHandler(user.score)">{{ levelLabel }}</span>
          </div>
        </div>
        <button v-if="!isSelf" type="button" class="profile-card__chat" @click="navigateChat">
          <Icon icon="tabler:message-circle" width="16" height="16" aria-hidden="true" />
          <span>发私信</span>
        </button>
      </div>

      <div class="profile-card__rows">
        <div v-if="user.intro" class="profile-row">
          <Icon icon="tabler:quote" class="profile-row__icon" width="18" height="18" aria-hidden="true" />
          <div class="profile-row__body">
            <p class="profile-row__label">
              简介
            </p>
            <p class="profile-row__value">
              {{ user.intro }}
            </p>
          </div>
        </div>

        <div class="profile-row">
          <Icon icon="tabler:trophy" class="profile-row__icon" width="18" height="18" aria-hidden="true" />
          <div class="profile-row__body">
            <p class="profile-row__label">
              经验值
            </p>
            <div class="profile-row__exp">
              <span class="profile-row__value">{{ user.score ?? 0 }} / {{ expTarget }}</span>
              <div class="profile-exp-bar">
                <div class="profile-exp-bar__fill" :style="{ width: `${expPercent}%` }" />
              </div>
            </div>
          </div>
        </div>

        <div class="profile-row">
          <Icon icon="tabler:id-badge-2" class="profile-row__icon" width="18" height="18" aria-hidden="true" />
          <div class="profile-row__body">
            <p class="profile-row__label">
              UID
            </p>
            <p class="profile-row__value">
              {{ user.userID }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- 动态列表：标题 + 数量 chip，瀑布流交由 PostList 渲染 -->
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
  padding: 8px 0 2rem;
  box-sizing: border-box;
  min-height: 100%;
  color: var(--color-text);
  background: var(--color-bg);
}

/* —— 资料卡（通用内容卡：卡底 + 1px 边框 + 大圆角，无阴影） —— */
.profile-card {
  margin: 0 12px 16px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.profile-card__head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
}

.profile-card__avatar {
  flex-shrink: 0;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--color-skeleton);
}

.profile-card__id {
  flex: 1;
  min-width: 0;
}

.profile-card__name {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text);
  line-height: 1.3;
  word-break: break-word;
}

.profile-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.profile-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 600;
  background: var(--accent-soft);
  color: var(--accent);
}

/* 私信按钮：次要胶囊，图标 + 文案 */
.profile-card__chat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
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

/* —— 资料信息行 —— */
.profile-card__rows {
  border-top: 1px solid var(--color-hr);
}

.profile-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 16px;

  & + .profile-row {
    border-top: 1px solid var(--color-hr);
  }
}

.profile-row__icon {
  flex-shrink: 0;
  color: var(--color-text-muted);
  margin-top: 2px;
}

.profile-row__body {
  min-width: 0;
  flex: 1;
}

.profile-row__label {
  margin: 0 0 2px;
  font-size: 12px;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.profile-row__value {
  margin: 0;
  font-size: 14px;
  color: var(--color-text);
  line-height: 1.5;
  word-break: break-word;
  white-space: pre-wrap;
}

.profile-row__exp {
  display: flex;
  align-items: center;
  gap: 10px;
}

.profile-exp-bar {
  flex: 1;
  height: 5px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  overflow: hidden;
}

.profile-exp-bar__fill {
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--accent);
  transition: width 0.3s ease;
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

@media screen and (max-width: 480px) {
  .profile-card__head {
    padding: 14px;
  }

  .profile-card__avatar {
    width: 56px;
    height: 56px;
  }

  .profile-card__name {
    font-size: 17px;
  }
}
</style>
