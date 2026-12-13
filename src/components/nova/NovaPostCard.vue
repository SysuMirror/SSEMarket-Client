<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import CoinThrowButton from '@/components/CoinThrowButton.vue'
import PostAudioButton from '@/components/PostAudioButton.vue'
import PostImageStrip from '@/components/PostImageStrip.vue'
import UserButton from '@/components/UserButton.vue'
import { usePostActions } from '@/composables/usePostActions'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { stripPostImageMarkup } from '@/utils/postImages'

const props = defineProps<{
  post: Post
  isNew?: boolean
}>()

const emit = defineEmits<{
  pinChange: [pinned: boolean]
  deleted: [post: Post]
}>()

const router = useRouter()
const { isSelf, canPinPost, like, handleUserActionDebounce } = usePostActions({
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
const tags = computed(() => (props.post.Tag || '').split(/[,，]/).map(tag => tag.trim()).filter(Boolean).slice(0, 2))
const excerpt = computed(() => stripPostImageMarkup(props.post.Content || '')
  .replace(/!?\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[[^\]]*\]\([^)]*$/gm, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[#>*_`~-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim())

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
    <div class="nova-post-card__top">
      <span class="nova-avatar">
        <img :src="avatar" :alt="author">
      </span>
      <span class="nova-post-card__author">{{ author }}</span>
      <span class="nova-post-card__dot">·</span>
      <span class="nova-post-card__time">{{ timeText }}</span>
      <span v-if="post.IsPinned" class="nova-pin">
        <Icon icon="tabler:pin-filled" width="12" height="12" />
        置顶
      </span>
      <span v-if="post.IsPrivate" class="nova-pin">
        <Icon icon="tabler:lock" width="12" height="12" />
        仅自己可见
      </span>
      <span v-if="isNew" class="nova-pin nova-pin--new">NEW</span>
      <UserButton
        class="nova-post-card__actions"
        compact
        :is-saved="post.IsSaved"
        :is-self="isSelf"
        :is-private="!!post.IsPrivate"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="handleUserActionDebounce"
      />
    </div>

    <h3>{{ post.Title }}</h3>
    <p class="nova-post-card__excerpt">
      {{ excerpt || '点击查看这条讨论。' }}
    </p>
    <PostImageStrip :post="post" />
    <div v-if="post.HotComment" class="nova-post-card__comment">
      <span class="nova-post-card__comment-name">{{ post.HotComment.userName }}</span>
      <span class="nova-post-card__comment-text">{{ post.HotComment.content }}</span>
      <span class="nova-post-card__comment-like"><Icon icon="tabler:heart" width="12" height="12" />{{ post.HotComment.likeNum }}</span>
    </div>

    <div class="nova-post-card__bottom" @click.stop>
      <span v-for="tag in tags" :key="tag" class="nova-tag">
        <Icon icon="tabler:tag" width="11" height="11" />
        {{ tag }}
      </span>
      <button type="button" class="nova-metric nova-metric--button" aria-label="查看评论" @click="openPost">
        <Icon icon="tabler:message-circle" width="13" height="13" />
        {{ compactNumber(post.Comment) }}
      </button>
      <button
        type="button"
        class="nova-metric nova-metric--button"
        :class="{ 'nova-metric--liked': post.IsLiked }"
        :aria-pressed="!!post.IsLiked"
        aria-label="点赞"
        @click="like"
      >
        <Icon :icon="post.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="13" height="13" />
        {{ compactNumber(post.Like) }}
      </button>
      <span class="nova-metric">
        <Icon icon="tabler:eye" width="13" height="13" />
        {{ compactNumber(post.Browse) }}
      </span>
      <span class="nova-metric nova-metric--heat">
        <Icon icon="tabler:flame" width="13" height="13" />
        {{ compactNumber(post.Heat) }}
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
      <span class="nova-post-card__audio">
        <PostAudioButton :post-id="post.PostID" compact />
      </span>
    </div>
  </article>
</template>

<style scoped>
.nova-post-card__actions {
  margin-left: auto;
}

.nova-post-card__actions :deep(.user-buttons__label) {
  display: none;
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
  flex-wrap: wrap;
}

.nova-post-card__audio {
  display: inline-flex;
  margin-left: auto;
}

.nova-pin--new {
  color: var(--nova-accent);
  background: var(--nova-accent-tint);
}
</style>
