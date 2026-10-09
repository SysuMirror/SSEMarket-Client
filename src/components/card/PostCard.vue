<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { delPost, updatePostPrivacy } from '@/api/editPostAndComment/editPost'

import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import { pinPost, unpinPost } from '@/api/browse/getPost'
import { showMsg } from '@/components/MessageBox'
import { applyPostMutation, usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { isPostOwner } from '@/utils/postOwner'

import BasicInfo from '../BasicInfo.vue'
import UserAvatar from '../UserAvatar.vue'
import UserButton from '../UserButton.vue'
import VoteLink from '../VoteLink.vue'
import BasicCard from './BasicCard.vue'

const { isDense, post, isNew, noSave = false } = defineProps<{
  isDense?: boolean
  post: Post
  isNew?: boolean
  noSave?: boolean
}>()

const router = useRouter()

const { updatePost } = usePostStore()

const { userInfo } = useUserStore()

// 是否显示置顶按钮:仅自己的帖子可见,后端校验主页分区+权限。
// 非主页帖点置顶会被后端拒绝,不影响系统。
const canPinPost = computed(() => isSelf.value)

/** 提取帖子预览图：优先 Photos（| 分割），不足时从 Content 提取 markdown 图片 */
const previewImages = computed<string[]>(() => {
  const imgs: string[] = []
  if (post.Photos) {
    imgs.push(...post.Photos.split('|').filter(Boolean))
  }
  if (imgs.length < 9 && post.Content) {
    // 匹配 ![alt](url)，支持跨行 URL
    const mdImgRe = /!\[[^\]]*?\]\(\s*([^)]+?)\s*\)/gs
    let m: RegExpExecArray | null
    while (imgs.length < 9 && (m = mdImgRe.exec(post.Content)) !== null) {
      const url = m[1].trim().replace(/\s+/g, '')
      if (url && !imgs.includes(url))
        imgs.push(url)
    }
  }
  return imgs.slice(0, 9)
})

/** 封面图：瀑布流卡片只展示首图，其余以数量角标提示 */
const coverImage = computed(() => previewImages.value[0] || '')
const coverCount = computed(() => previewImages.value.length)

/** 摘要文本：去掉 markdown 图片语法，只保留纯文本 */
const excerptText = computed(() => {
  const raw = post.Content || ''
  const cleaned = raw.replace(/!\[[^\]]*?\]\([^)]*?\)/g, '').trim()
  return cleaned.slice(0, 100) || 'loading'
})

/** 热门评论纯文本预览:去掉 markdown 图片语法,只保留文字 */
const hotCommentExcerpt = computed(() => {
  const raw = post.HotComment?.content || ''
  const cleaned = raw.replace(/!\[[^\]]*?\]\([^)]*?\)/g, '').trim()
  if (cleaned.length <= 50)
    return cleaned
  return `${cleaned.slice(0, 50)}…`
})

/** 卡片脚部悬停提示用的完整时间 */
const postTimeText = computed(() => {
  return new Date(post.PostTime).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
})

/** 点击热门评论预览块跳转帖子详情 */
function goDetail() {
  router.push(`/postdetail/${post.PostID}`)
}

const isSelf = computed(() => isPostOwner(post, userInfo))

const profileOwnerId = computed(() => {
  const p = post
  const n = Number(p.UserID ?? (p as { userID?: number }).userID ?? (p as { user_id?: number }).user_id)
  if (Number.isFinite(n) && n > 0)
    return n
  return 0
})

async function like() {
  try {
    await likePost(post.PostID, userInfo.phone)
    useCustomEvent('like')
  }
  catch (e) {
    showMsg('失败')
    console.error(e)
  }
}

const handleUserActionDebounce = debounceAsync(handleUserAction)
async function handleUserAction(type: 'delete' | 'save' | 'privacy' | 'pin' | 'unpin') {
  switch (type) {
    case 'save': {
      try {
        const { ok, msg, isSaved } = await savePost(
          post.PostID,
          userInfo.phone,
        )
        if (!ok) {
          showMsg(msg || '失败了:-(')
          return
        }
        useCustomEvent('save', isSaved ?? !post.IsSaved)
      }
      catch (e) {
        console.error(e)
        showMsg('失败了:-(')
      }
      break
    }
    case 'delete': {
      try {
        await delPost(post.PostID)
        useCustomEvent('delete')
      }
      catch (error) {
        console.error(error)
        showMsg('删除失败，请稍后再试')
      }
      break
    }
    case 'privacy': {
      try {
        const nextPrivate = !post.IsPrivate
        await updatePostPrivacy(post.PostID, userInfo.phone, nextPrivate)
        useCustomEvent('privacy', nextPrivate)
        showMsg(nextPrivate ? '已设为仅自己可见' : '已公开')
      }
      catch (error) {
        console.error(error)
        showMsg('设置失败，请稍后再试')
      }
      break
    }
    case 'pin': {
      try {
        const { ok, msg } = await pinPost(post.PostID)
        if (!ok) {
          showMsg(msg || '置顶失败')
          return
        }
        post.IsPinned = true
        showMsg('已置顶 1 小时')
        // 通知上层刷新置顶列表(主页场景下 store 会重置 pinnedPosts)
        usePinCustomEvent(true)
      }
      catch (error) {
        console.error(error)
        showMsg('置顶失败，请稍后再试')
      }
      break
    }
    case 'unpin': {
      try {
        const { ok, msg } = await unpinPost(post.PostID)
        if (!ok) {
          showMsg(msg || '取消置顶失败')
          return
        }
        post.IsPinned = false
        showMsg('已取消置顶')
        usePinCustomEvent(false)
      }
      catch (error) {
        console.error(error)
        showMsg('取消置顶失败，请稍后再试')
      }
      break
    }
  }
}

// pin/unpin 后需要刷新主页置顶列表。
// emit 事件让父级(HomeView)调用 store.refreshPinned。
const pinEmits = defineEmits<{ pinChange: [pinned: boolean] }>()
function usePinCustomEvent(pinned: boolean) {
  pinEmits('pinChange', pinned)
}

function useCustomEvent(type: 'delete' | 'save' | 'like' | 'privacy', value?: boolean) {
  const synced = type === 'save'
    ? updatePost(post.PostID, type, undefined, value)
    : updatePost(post.PostID, type, value)
  if (!synced && (type === 'like' || type === 'save' || type === 'privacy')) {
    if (type === 'save' && typeof value === 'boolean')
      post.IsSaved = value
    else
      applyPostMutation(post, type, value)
  }
}
</script>

<template>
  <!-- 紧凑管理模式（个人主页管理等）：保留原列表卡结构 -->
  <BasicCard v-if="isDense" class="feed-card post-card post-card--dense" :class="{ 'new-post': isNew }">
    <div v-if="isSelf" class="post-card__dense-toolbar">
      <UserButton
        class="post-card__toolbar"
        compact
        no-save
        :is-self="true"
        :is-private="!!post.IsPrivate"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="handleUserActionDebounce"
      />
    </div>
    <div class="extension-slot">
      <slot name="right-extension" />
    </div>
    <RouterLink class="post-card__link" :to="`/postdetail/${post.PostID}`">
      <div class="post-card__title-wrap">
        <span v-if="post.IsPinned" class="post-card__pinned-badge">
          <Icon icon="tabler:pinned-filled" width="11" height="11" aria-hidden="true" />
          置顶
        </span>
        <span v-if="post.IsPrivate" class="post-card__private-badge">仅自己可见</span>
        <h3 class="post-card__title">
          {{ post.Title || '' }}
        </h3>
      </div>
    </RouterLink>
    <div class="extension-slot">
      <slot name="center-extension" />
    </div>
    <BasicInfo
      :is-dense="true"
      :time="post.PostTime"
      :browse="post.Browse"
      :comment="post.Comment"
      :is-like="post.IsLiked"
      :like="post.Like"
      @like-change="like"
    />
  </BasicCard>

  <!-- 瀑布流笔记卡：封面 + 标题 + 作者/互动脚部 -->
  <article
    v-else
    class="note-card"
    :class="{ 'note-card--plain': !coverImage, 'note-card--pinned': post.IsPinned }"
  >
    <RouterLink class="note-card__link" :to="`/postdetail/${post.PostID}`">
      <div v-if="coverImage" class="note-card__cover">
        <img
          :src="coverImage"
          loading="lazy"
          decoding="async"
          class="note-card__cover-img"
          alt=""
        >
        <span v-if="coverCount > 1" class="note-card__cover-count">
          <Icon icon="tabler:photos" width="13" height="13" aria-hidden="true" />
          {{ coverCount }}
        </span>
      </div>
      <div class="note-card__body">
        <div v-if="post.IsPinned || post.IsPrivate || isNew" class="note-card__chips">
          <span v-if="post.IsPinned" class="note-card__chip note-card__chip--pin">
            <Icon icon="tabler:pinned-filled" width="11" height="11" aria-hidden="true" />
            置顶
          </span>
          <span v-if="isNew" class="note-card__chip note-card__chip--new">NEW</span>
          <span v-if="post.IsPrivate" class="note-card__chip">仅自己可见</span>
        </div>
        <h3 class="note-card__title">
          {{ post.Title || '' }}
        </h3>
        <p v-if="!coverImage" class="note-card__excerpt">
          {{ excerptText }}
        </p>
        <p v-if="post.HotComment && hotCommentExcerpt" class="note-card__hot">
          <Icon icon="tabler:message-circle" width="13" height="13" aria-hidden="true" />
          <span class="note-card__hot-text">{{ post.HotComment.userName || '匿名用户' }}：{{ hotCommentExcerpt }}</span>
        </p>
      </div>
    </RouterLink>
    <div class="extension-slot">
      <slot name="right-extension" />
    </div>
    <footer class="note-card__footer">
      <UserAvatar
        class="note-card__avatar"
        size="compact"
        :src="post.UserAvatar"
        :user-id="profileOwnerId"
        :user-identity="post.UserIdentity"
        :user-score="0"
        :user-phone="post.UserTelephone"
      />
      <span class="note-card__author" :title="postTimeText">{{ post.UserName }}</span>
      <VoteLink :post-i-d="post.PostID" variant="muted" class="note-card__vote" />
      <span class="note-card__spacer" />
      <button
        type="button"
        class="note-card__stat"
        :class="{ 'note-card__stat--liked': post.IsLiked }"
        :aria-pressed="!!post.IsLiked"
        aria-label="点赞"
        @click.prevent.stop="like"
      >
        <Icon :icon="post.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="17" height="17" aria-hidden="true" />
        <span>{{ post.Like < 0 ? 0 : post.Like }}</span>
      </button>
      <RouterLink class="note-card__stat note-card__stat--muted" :to="`/postdetail/${post.PostID}`" aria-label="评论数">
        <Icon icon="tabler:message-circle" width="17" height="17" aria-hidden="true" />
        <span>{{ post.Comment < 0 ? 0 : post.Comment }}</span>
      </RouterLink>
    </footer>
    <div class="extension-slot">
      <slot name="center-extension" />
    </div>
    <!-- 收藏/置顶/可见性等管理操作：悬停浮现在封面右上角 -->
    <div v-if="isSelf || !noSave" class="note-card__actions">
      <UserButton
        compact
        :is-saved="post.IsSaved"
        :is-self="isSelf"
        :is-private="!!post.IsPrivate"
        :no-save="noSave"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="handleUserActionDebounce"
      />
    </div>
  </article>
</template>

<style scoped lang="scss">
/* ===== 紧凑管理卡（dense） ===== */
.post-card__dense-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 4px;
}

.post-card__toolbar {
  flex-shrink: 0;
}

.post-card__link {
  display: block;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}

.post-card__title-wrap {
  margin-top: 2px;
}

.post-card--dense .post-card__title-wrap {
  margin-top: 0;
}

.post-card__pinned-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-sm, 4px);
  background: var(--accent);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  box-shadow: 0 1px 3px color-mix(in srgb, var(--accent) 40%, transparent);
}

.post-card__private-badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-sm, 4px);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.post-card__title {
  margin: 0 0 4px;
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-text);
}

.extension-slot {
  position: relative;
}

/* ===== 瀑布流笔记卡 ===== */
.note-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  border-radius: var(--radius-lg);
  -webkit-tap-highlight-color: transparent;
}

.note-card__link {
  display: block;
  color: inherit;
  text-decoration: none;
}

.note-card__cover {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-skeleton);
  /* 隔离子元素 transform，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

.note-card__cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.4s ease;
}

@media (hover: hover) {
  .note-card:hover .note-card__cover-img {
    transform: scale(1.04);
  }
}

.note-card__cover-count {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.note-card__body {
  padding: 8px 2px 0;
  min-width: 0;
}

.note-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}

.note-card__chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 500;

  &--pin {
    background: var(--accent-soft);
    color: var(--accent);
  }

  &--new {
    background: var(--color-unread-bg);
    color: var(--color-unread-text);
    font-weight: 700;
    letter-spacing: 0.5px;
  }
}

.note-card__title {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  font-weight: 600;
  color: var(--color-text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.note-card__excerpt {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.note-card__hot {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--color-text-muted);
  min-width: 0;
}

.note-card__hot-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 无封面帖：浅底描边文字卡 */
.note-card--plain {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  padding: 12px 12px 8px;

  .note-card__body {
    padding: 0;
  }
}

/* 置顶帖：封面/文字卡加主色描边锚点 */
.note-card--pinned {
  .note-card__cover,
  &.note-card--plain {
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--accent) 55%, transparent);
  }
}

.note-card__footer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 2px 0;
  min-width: 0;
}

.note-card__avatar {
  flex-shrink: 0;
}

/* UserAvatar 根元素自带 --userImage 声明，须在同一元素上覆盖 */
.note-card__avatar.user--compact {
  --userImage: 20px;
}

.note-card__author {
  font-size: 12px;
  color: var(--color-text-secondary);
  max-width: 38%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-card__vote {
  flex-shrink: 1;
  min-width: 0;
}

.note-card__spacer {
  flex: 1;
}

.note-card__stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  margin: 0;
  padding: 3px 7px;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--liked,
  &--liked:hover {
    background: transparent;
    color: var(--color-like);
  }

  &--muted {
    text-decoration: none;
  }
}

/* 窄列（移动端双列）：隐藏投票入口与评论数，保留作者名与点赞数。
   双类名 + 置于基础规则之后，避免同权重 display 被覆盖 */
@media screen and (max-width: 480px) {
  .note-card__vote,
  .note-card__stat.note-card__stat--muted {
    display: none;
  }

  .note-card__author {
    max-width: 46%;
  }
}

.note-card__actions {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  display: flex;
  opacity: 0;
  transition: opacity 0.15s ease;
  border-radius: var(--radius-full);
  background: var(--color-nav-bg);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
  padding: 2px 4px;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.note-card:hover .note-card__actions,
.note-card:focus-within .note-card__actions {
  opacity: 1;
}

@media (hover: none) {
  .note-card__actions {
    opacity: 1;
  }
}
</style>
