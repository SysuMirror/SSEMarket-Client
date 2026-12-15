<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CoinThrowButton from '@/components/CoinThrowButton.vue'
import { showImg } from '@/components/ImageShower'
import PostActionMenu from '@/components/nova/PostActionMenu.vue'
import PostManageMenu from '@/components/nova/PostManageMenu.vue'
import PostImageStrip from '@/components/PostImageStrip.vue'
import { usePostActions } from '@/composables/usePostActions'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelNameHandler, levelToneHandler } from '@/utils/level'
import { extractPostImages, stripPostImageMarkup } from '@/utils/postImages'

const props = defineProps<{
  post: Post
  isNew?: boolean
}>()

const emit = defineEmits<{
  pinChange: [pinned: boolean]
  deleted: [post: Post]
}>()

const router = useRouter()
const { isSelf, like } = usePostActions({
  post: () => props.post,
  onPinChange: pinned => emit('pinChange', pinned),
  onDelete: post => emit('deleted', post),
})

const avatar = computed(() => {
  if (props.post.IsAnonymous)
    return defaultAvatarFor(0)
  return props.post.UserAvatar || defaultAvatarFor(props.post.UserID || 0)
})

const author = computed(() => props.post.IsAnonymous ? '匿名同学' : props.post.UserName)
// 作者等级/称号：满级优先显示自定义称号，其余显示等级名；匿名帖不显示
const authorLevel = computed(() => {
  if (props.post.IsAnonymous)
    return ''
  const score = props.post.UserScore || 0
  const customTitle = (props.post.UserTitle || '').trim()
  if (score >= 5000 && customTitle)
    return customTitle
  return levelNameHandler(score)
})
const authorLevelTone = computed(() => `lv-tone-${levelToneHandler(props.post.UserScore || 0)}`)
const tags = computed(() => (props.post.Tag || '').split(/[,，]/).map(tag => tag.trim()).filter(Boolean).slice(0, 2))
const excerpt = computed(() => stripPostImageMarkup(props.post.Content || '')
  .replace(/!?\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[[^\]]*\]\([^)]*$/gm, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[#>*_`~-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim())

const hotCommentText = computed(() => stripPostImageMarkup(props.post.HotComment?.content || '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim())
const hotCommentImage = computed(() => extractPostImages(props.post.HotComment?.content || '')[0] || '')
// 热评头像：地址失效时回退；小秋的热评固定用站内自带的头像
const xiaoqiuAvatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`
const hotCommentAvatarFallback = computed(() =>
  (props.post.HotComment?.userName || '').startsWith('小秋')
    ? xiaoqiuAvatarUrl
    : defaultAvatarFor(props.post.HotComment?.userID || 0),
)
const hotCommentAvatar = ref('')
watch(
  () => props.post.HotComment?.userAvatar,
  (url) => {
    hotCommentAvatar.value = url || hotCommentAvatarFallback.value
  },
  { immediate: true },
)

function onHotCommentAvatarError() {
  hotCommentAvatar.value = hotCommentAvatarFallback.value
}
const hotCommentLevel = computed(() => {
  const score = props.post.HotComment?.userScore || 0
  const customTitle = (props.post.HotComment?.userTitle || '').trim()
  if (score >= 5000 && customTitle)
    return customTitle
  return levelNameHandler(score)
})
const hotCommentLevelClass = computed(() => levelClassHandler(props.post.HotComment?.userScore || 0))

const timeText = computed(() => {
  const date = new Date(props.post.PostTime)
  if (Number.isNaN(date.getTime()))
    return ''
  const diff = Date.now() - date.getTime()
  if (diff < 60_000)
    return '刚刚'
  if (diff < 3_600_000)
    return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000)
    return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 604_800_000)
    return `${Math.floor(diff / 86_400_000)} 天前`
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(date)
})

function compactNumber(value: number) {
  if (value >= 10_000)
    return `${(value / 10_000).toFixed(1)}w`
  if (value >= 1_000)
    return `${(value / 1_000).toFixed(1)}k`
  return String(value || 0)
}

function onThrown(myCoins: number, coinNum: number) {
  // 投币弹窗回写的是当前列表项对象，与旧卡片行为一致。
  // eslint-disable-next-line vue/no-mutating-props
  props.post.MyCoins = myCoins
  // eslint-disable-next-line vue/no-mutating-props
  props.post.Coin = coinNum
}

function openPost() {
  router.push(`/postdetail/${props.post.PostID}`)
}
</script>

<template>
  <article
    class="nova-post-card"
    :class="{ 'nova-post-card--pinned': post.IsPinned, 'nova-post-card--new': isNew }"
    @click="openPost"
  >
    <div v-if="post.IsPinned || post.IsPrivate || isNew" class="nova-post-card__flags">
      <span v-if="post.IsPinned" class="nova-pin">
        <Icon icon="tabler:pin-filled" width="12" height="12" />
        置顶
      </span>
      <span v-if="post.IsPrivate" class="nova-pin">
        <Icon icon="tabler:lock" width="12" height="12" />
        仅自己可见
      </span>
      <span v-if="isNew" class="nova-pin nova-pin--new">NEW</span>
    </div>

    <div class="nova-post-card__title-row">
      <h3>{{ post.Title }}</h3>
      <PostManageMenu
        v-if="isSelf"
        class="nova-post-card__manage"
        :post="post"
        @pin-change="pinned => emit('pinChange', pinned)"
        @deleted="deleted => emit('deleted', deleted)"
      />
    </div>
    <p class="nova-post-card__excerpt">
      {{ excerpt || '点击查看这条讨论。' }}
    </p>
    <PostImageStrip :post="post" />
    <div v-if="post.HotComment" class="nova-post-card__comment">
      <div class="nova-post-card__comment-head">
        <img
          :src="hotCommentAvatar"
          class="nova-post-card__comment-avatar"
          alt=""
          loading="lazy"
          @error="onHotCommentAvatarError"
        >
        <span class="nova-post-card__comment-name">{{ post.HotComment.userName }}</span>
        <span class="nova-post-card__comment-level" :class="hotCommentLevelClass">{{ hotCommentLevel }}</span>
        <span class="nova-post-card__comment-like"><Icon icon="tabler:heart" width="12" height="12" />{{ post.HotComment.likeNum }}</span>
      </div>
      <div class="nova-post-card__comment-body">
        <img
          v-if="hotCommentImage"
          :src="hotCommentImage"
          class="nova-post-card__comment-image"
          alt="评论图片预览"
          loading="lazy"
          @click.stop="showImg(hotCommentImage)"
          @error="(event) => { (event.target as HTMLImageElement).style.display = 'none' }"
        >
        <span class="nova-post-card__comment-text">{{ hotCommentText || '图片评论' }}</span>
      </div>
    </div>

    <div class="nova-post-card__bottom" @click.stop>
      <div class="nova-post-card__meta-left">
        <div class="nova-post-card__byline">
          <span class="nova-avatar nova-post-card__avatar">
            <img :src="avatar" :alt="author">
          </span>
          <span class="nova-post-card__author">{{ author }}</span>
          <span
            v-if="authorLevel"
            class="nova-post-card__level"
            :class="authorLevelTone"
          >{{ authorLevel }}</span>
          <span class="nova-post-card__dot">·</span>
          <span class="nova-post-card__time">{{ timeText }}</span>
        </div>
        <span v-for="tag in tags" :key="tag" class="nova-tag">
          <Icon icon="tabler:tag" width="11" height="11" />
          {{ tag }}
        </span>
      </div>
      <div class="nova-post-card__meta-right">
        <div class="nova-post-card__metrics">
          <button
            type="button"
            class="nova-metric nova-metric--button"
            :class="{ 'nova-metric--liked': post.IsLiked }"
            :aria-pressed="!!post.IsLiked"
            aria-label="点赞"
            @click="like"
          >
            <Icon :icon="post.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="14" height="14" />
            {{ compactNumber(post.Like) }}
          </button>
          <span class="nova-metric">
            <Icon icon="tabler:eye" width="14" height="14" />
            {{ compactNumber(post.Browse) }}
          </span>
          <CoinThrowButton
            target-type="post"
            :target-i-d="post.PostID"
            :my-coins="post.MyCoins"
            :coin-num="post.Coin"
            :self="isSelf"
            variant="muted"
            @thrown="onThrown"
          />
        </div>
        <div class="nova-post-card__save">
          <PostActionMenu
            :post="post"
            save-only
            @pin-change="pinned => emit('pinChange', pinned)"
            @deleted="deleted => emit('deleted', deleted)"
          />
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.nova-post-card__flags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.nova-post-card__flags .nova-pin {
  margin-left: 0;
}

.nova-post-card__title-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.nova-post-card__title-row h3 {
  min-width: 0;
  flex: 1;
}

.nova-post-card__manage {
  flex: 0 0 auto;
  margin: -4px -6px 0 0;
}

.nova-post-card__manage :deep(.post-manage__trigger) {
  border-radius: 8px;
  background: transparent;
  color: var(--nova-muted);
}

.nova-post-card__manage :deep(.post-manage__trigger:hover),
.nova-post-card__manage :deep(.post-manage__trigger:focus-visible) {
  background: var(--nova-surface-2);
  color: var(--nova-ink);
}

.nova-post-card__byline {
  display: inline-flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  color: var(--nova-muted);
  font-size: 12px;
}

.nova-post-card__level {
  flex: 0 0 auto;
  overflow: hidden;
  max-width: 120px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 650;
  line-height: 1.55;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-post-card__avatar {
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  border: 0;
}

.nova-post-card__avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.nova-post-card__byline .nova-post-card__author {
  overflow: hidden;
  max-width: 260px;
  color: var(--nova-ink-soft);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-post-card__meta-left {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.nova-post-card__meta-right {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px 12px;
  margin-left: auto;
}

.nova-post-card__byline .nova-post-card__dot,
.nova-post-card__byline .nova-post-card__time {
  flex: 0 0 auto;
  white-space: nowrap;
}

.nova-post-card__save :deep(.user-buttons__label) {
  display: none;
}

.nova-post-card__save {
  display: flex;
  flex: 0 0 auto;
}

.nova-post-card__save :deep(.user-buttons__btn) {
  width: 34px;
  min-width: 34px;
  min-height: 34px;
  padding: 0;
}

.nova-metric--button {
  border: 0;
  background: transparent;
  cursor: pointer;
  font: inherit;
}

.nova-metric--liked {
  color: var(--nova-danger, #dc2846);
}

.nova-post-card__bottom {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-top: 14px;
}

.nova-post-card__metrics {
  display: flex;
  align-items: center;
  gap: 14px;
}

.nova-post-card__comment {
  display: grid;
  gap: 5px;
  min-width: 0;
  margin-top: 12px;
  padding: 2px 0 2px 12px;
  border-left: 2px solid var(--nova-line-strong);
  background: transparent;
  color: var(--nova-ink-soft);
  font-size: 13px;
  line-height: 1.55;
}

.nova-post-card__comment-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.nova-post-card__comment-avatar {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  border-radius: 50%;
  object-fit: cover;
}

.nova-post-card__comment-name {
  overflow: hidden;
  color: var(--nova-ink);
  font-size: 12px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-post-card__comment-level {
  flex: 0 0 auto;
  color: var(--nova-muted);
  font-size: 10px;
}

.nova-post-card__comment-body {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-left: 26px;
}

.nova-post-card__comment-image {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  border-radius: 6px;
  object-fit: cover;
  cursor: zoom-in;
}

.nova-post-card__comment-text {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-post-card__comment-like {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  color: var(--nova-muted);
  font-size: 11px;
}

.nova-metric,
.nova-post-card__metrics :deep(.coin-throw) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0;
  color: var(--nova-muted);
  font-size: 12px;
  line-height: 1;
}

.nova-post-card__metrics :deep(.coin-throw__coin) {
  width: 14px;
  height: 14px;
}

@media (max-width: 768px) {
  .nova-post-card {
    padding: 18px 2px;
  }

  .nova-post-card__save :deep(.user-buttons__btn) {
    width: 40px;
    min-width: 40px;
    min-height: 40px;
  }

  .nova-post-card h3 {
    display: -webkit-box;
    overflow: hidden;
    margin-top: 8px;
    font-size: 16px;
    line-height: 1.45;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .nova-post-card__excerpt {
    display: -webkit-box;
    overflow: hidden;
    margin-top: 5px;
    font-size: 13px;
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .nova-post-card__comment {
    margin-top: 10px;
    padding: 2px 0 2px 10px;
    font-size: 13px;
  }

  .nova-post-card__byline .nova-post-card__author {
    max-width: 200px;
  }

  .nova-post-card__bottom {
    gap: 8px 10px;
    margin-top: 12px;
  }

  .nova-post-card__metrics {
    gap: 14px;
  }

  .nova-metric,
  .nova-post-card__metrics :deep(.coin-throw) {
    min-width: 36px;
    min-height: 36px;
    padding: 0 6px;
    font-size: 12px;
  }
}

.nova-pin--new {
  color: var(--nova-accent);
  background: var(--nova-accent-tint);
}
</style>
