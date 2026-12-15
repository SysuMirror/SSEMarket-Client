<script setup lang="ts">
import type { Post } from '@/types/post'
import { computed, defineAsyncComponent, ref, useTemplateRef } from 'vue'
import { sendComment } from '@/api/editPostAndComment/editComment'
import { delPost, updatePostPrivacy } from '@/api/editPostAndComment/editPost'

import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import { showMsg } from '@/components/MessageBox'
import BlockButton from '@/components/nova/BlockButton.vue'

import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'

import { isPostOwner } from '@/utils/postOwner'

import BasicInfo from '../BasicInfo.vue'
import CommentToolbar from '../comment/CommentToolbar.vue'
import MarkdownContainer from '../MarkdownContainer.vue'
import PostWatchButton from '../PostWatchButton.vue'
import UserAvatar from '../UserAvatar.vue'
import UserButton from '../UserButton.vue'
import VoteLink from '../VoteLink.vue'

const { post, region = 'all' } = defineProps<{
  post: Post
  /** all：完整卡片（默认）；media：仅封面媒体；meta：作者/操作/正文/时间（弹层右栏） */
  region?: 'all' | 'media' | 'meta'
}>()

const emits = defineEmits<{
  infoChange: [type: 'delete' | 'save' | 'like' | 'privacy', payload?: boolean]
  watchChange: [watched: boolean]
}>()

const OldImages = defineAsyncComponent(() => import('@/components/OldImages.vue'))

const MarkdownEditor = defineAsyncComponent(
  () => import('../MarkdownEditor.vue'),
)

const commentButtonIsShow = ref(false)

const commentContent = ref('')
const commentSubmitting = ref(false)

const { userInfo } = useUserStore()

const isSelf = computed(() => isPostOwner(post, userInfo))

const profileOwnerId = computed(() => {
  const p = post
  const n = Number(p.UserID ?? (p as { userID?: number }).userID ?? (p as { user_id?: number }).user_id)
  if (Number.isFinite(n) && n > 0)
    return n
  return 0
})

const extraMentionUsers = computed(() => {
  const list: Array<{ name: string, userID: number }> = []
  const name = (post.UserName || '').trim()
  const id = profileOwnerId.value
  if (name && id > 0)
    list.push({ name, userID: id })
  return list
})

const postTimeText = computed(() => {
  return new Date(post.PostTime).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

const root = useTemplateRef('root')
/**
 * @description 发送评论
 */

async function sendCommentFunc() {
  const res = await sendComment(
    commentContent.value,
    Number(post.PostID),
    userInfo.phone,
  )
  if (res) {
    commentContent.value = ''
    commentButtonIsShow.value = false
    return true
  }
  else {
    return false
  }
}

const handleUserActionDebounce = debounceAsync(handleUserAction)

async function submitComment() {
  if (commentSubmitting.value)
    return
  if (!commentContent.value.trim()) {
    showMsg('请输入评论内容')
    return
  }
  commentSubmitting.value = true
  try {
    const result = await sendCommentFunc()
    if (!result) {
      showMsg('评论失败，请稍后再试', 'error')
      return
    }
    root.value?.dispatchEvent(new CustomEvent('comment-handle', {
      bubbles: true,
    }))
  }
  finally {
    commentSubmitting.value = false
  }
}

async function handleUserAction(type: 'delete' | 'save' | 'privacy') {
  // 后端没有返回数据，不要赋值后再更新
  switch (type) {
    case 'save':{
      try {
        const { ok, msg, isSaved } = await savePost(
          post.PostID,
          userInfo.phone,
        )
        if (!ok) {
          showMsg(msg || '失败了:-(', 'error')
          return
        }
        useCustomEvent('save', isSaved ?? !post.IsSaved)
      }
      catch (e) {
        console.error(e)
        showMsg('失败了:-(', 'error')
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
        showMsg(nextPrivate ? '已设为仅自己可见' : '已公开', 'success')
      }
      catch (error) {
        console.error(error)
        showMsg('设置失败，请稍后再试')
      }
    }
  }
}

/**
 * @description 点赞。
 */
async function like() {
  // 后端没有返回数据，不要赋值后再更新
  try {
    await likePost(post.PostID, userInfo.phone)
    useCustomEvent('like')
  }
  catch (e) {
    showMsg('失败')
    console.error(e)
  }
}

function useCustomEvent(type: 'delete' | 'save' | 'like' | 'privacy', payload?: boolean) {
  emits('infoChange', type, payload)
}
</script>

<template>
  <!-- region=all 时复用 card-root 全局卡片外观（与原 BasicCard 包裹等价） -->
  <div
    ref="root"
    class="detail-card flex flex-col"
    :class="region === 'all' ? 'card-root mx-a' : `detail-card--${region}`"
  >
    <!-- 作者行 + 管理操作（meta / all） -->
    <template v-if="region !== 'media'">
      <div class="detail-card__head">
        <div class="detail-card__profile">
          <UserAvatar
            :src="post.UserAvatar"
            :user-id="profileOwnerId"
            :user-identity="post.UserIdentity"
            :user-name="post.UserName"
            :user-score="post.UserScore"
            :user-title="post.UserTitle"
          />
        </div>
        <BlockButton
          v-if="!isSelf && post.UserID"
          compact
          :user-id="post.UserID"
          :user-name="post.UserName"
        />
        <UserButton
          class="detail-card__toolbar"
          compact
          :is-saved="post.IsSaved"
          :is-self="isSelf"
          :is-private="!!post.IsPrivate"
          @user-action="handleUserActionDebounce"
        />
      </div>
      <div class="extension-slot">
        <slot name="right-extension" />
      </div>
    </template>
    <!-- 标题 + 正文 + 数据（all） -->
    <template v-if="region === 'all'">
      <div class="card-title">
        <span v-if="post.IsPrivate" class="detail-card__private-badge">仅自己可见</span>
        <h2>
          {{ post.Title || '' }}
        </h2>
      </div>
      <MarkdownContainer
        :markdown-content="post.Content || 'loading'"
        :extra-mention-users="extraMentionUsers"
      />
      <template v-if="post.Photos">
        <OldImages :photos="post.Photos" />
      </template>
      <BasicInfo :time="post.PostTime" :browse="post.Browse" :comment="post.Comment" :is-like="post.IsLiked" :like="post.Like" @like-change="like" />
    </template>
    <!-- 操作条 + 写评论（all）；弹层 meta 的操作收进弹层底部操作条 -->
    <template v-if="region === 'all'">
      <CommentToolbar
        reply-label="写评论"

        reply-align-end reply-prominent no-top-border
        :reply-open="commentButtonIsShow"
        :show-sub-toggle="false"
        @toggle-reply="commentButtonIsShow = !commentButtonIsShow"
      >
        <template #leading>
          <div class="detail-card__leading">
            <PostWatchButton
              :post-i-d="post.PostID"
              :watched="!!post.IsWatched"
              variant="prominent"
              @watched-change="(w) => emits('watchChange', w)"
            />
            <VoteLink :post-i-d="post.PostID" variant="prominent" />
          </div>
        </template>
      </CommentToolbar>
      <div v-if="commentButtonIsShow" class="comment-compose max-w-full">
        <MarkdownEditor
          v-model="commentContent"
          compact
          placeholder="写下你的评论…（@昵称+空格 可通知对方）"
          :submit-busy="commentSubmitting"
          @send="submitComment"
        />
      </div>
    </template>
    <!-- 右栏：标题 + 正文 + 日期（meta） -->
    <template v-if="region === 'meta'">
      <div class="card-title">
        <span v-if="post.IsPrivate" class="detail-card__private-badge">仅自己可见</span>
        <h2>
          {{ post.Title || '' }}
        </h2>
      </div>
      <MarkdownContainer
        :markdown-content="post.Content || 'loading'"
        :extra-mention-users="extraMentionUsers"
      />
      <div class="detail-card__date">
        {{ postTimeText }}
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
/* 头像与操作按钮同一行：垂直居中，按钮靠右 */
.detail-card__head {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  margin-bottom: 4px;
}

.detail-card__profile {
  flex: 1 1 auto;
  min-width: 0;

  :deep(.user) {
    flex: 1;
    min-width: 0;
    width: auto;
    height: auto;
    min-height: var(--userImage, 50px);
  }

  :deep(.user__cluster) {
    align-items: center;
  }
}

.detail-card__toolbar {
  flex-shrink: 0;
  align-self: center;
}

/* 扩展插槽定位 */
.extension-slot {
  position: relative;
}

/* 标题：笔记式排版，大字号重字重 */
.card-title {
  margin-top: 10px;
  margin-bottom: 10px;

  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    line-height: 1.4;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
}

/* 私密徽标：主色系小胶囊 */
.detail-card__private-badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 8px;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

/* 正文与图片之后的留白，交给数据栏的分隔线收束 */
.detail-card :deep(.basic-info) {
  margin-top: 4px;
}

.detail-card__leading {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* ===== 弹层分区模式 ===== */
/* meta：右栏信息面板（作者行 + 码住/投票/写评论 + 标题正文 + 日期） */
.detail-card--meta {
  gap: 12px;
  padding: 18px 20px 12px;
  background: var(--color-card);
}

.detail-card--meta .detail-card__head {
  margin-bottom: 0;
}

.detail-card--meta .detail-card__profile {
  --userImage: 40px;
}

.detail-card--meta :deep(.user) {
  --userImage: 40px;
}

.detail-card--meta :deep(.card-title) {
  margin-top: 4px;
}

.detail-card--meta .detail-card__date {
  font-size: 12px;
  color: var(--color-text-muted);
}
</style>
