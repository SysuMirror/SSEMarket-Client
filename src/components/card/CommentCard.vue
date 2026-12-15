<script setup lang="ts">
import type { Ref } from 'vue'
import type { Comment } from '@/types/comment'
import { Icon } from '@iconify/vue'
import {
  computed,
  defineAsyncComponent,
  inject,
  nextTick,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { delComment, sendPComment } from '@/api/editPostAndComment/editComment'
import { likeRatingComment } from '@/api/rating'
import { likePostComment } from '@/api/SaveAndLike/SaveAndLike'

import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { buildMentionPrefix } from '@/utils/mention'
import { scrollElementBelowHeader } from '@/utils/scrollBelowHeader'
import CommentComposer from '../comment/CommentComposer.vue'
import MarkdownContainer from '../MarkdownContainer.vue'
import { showMsg } from '../MessageBox'
import UserAvatar from '../UserAvatar.vue'
import UserButton from '../UserButton.vue'

const {
  comment,
  postId,
  commentable = true,
  likeMode = 'post',
} = defineProps<{
  comment: Comment
  postId: number
  commentable?: boolean
  isDense?: boolean
  likeMode?: 'post' | 'rating'
}>()

const CCommentCard = defineAsyncComponent(
  () => import('@/components/card/CCommentCard.vue'),
)

const root = useTemplateRef('root')
const subThreadRef = useTemplateRef('subThread')

const commentButtonIsShow = ref(false)
const commentContent = ref('')
const showSubComment = ref(false)
const commentSubmitting = ref(false)

/**
 * 详情页底部「说点什么」编辑器展开时广播的收起信号（PostDetailView provide）：
 * 底部编辑器与楼层内联编辑器互斥，不同时在屏；本卡被其他页面复用时无此注入
 */
const dismissInlineReplies = inject<Ref<number>>('dismissInlineReplies')
if (dismissInlineReplies) {
  watch(dismissInlineReplies, () => {
    commentButtonIsShow.value = false
  })
}

const { userInfo } = useUserStore()

type CommentWithAuthorKeys = Comment & {
  authorID?: number
  author_id?: number
}

const commentAuthorProfileId = computed(() => {
  const c = comment as CommentWithAuthorKeys
  const n = Number(c.AuthorID ?? c.authorID ?? c.author_id)
  if (Number.isFinite(n) && n > 0)
    return n
  return 0
})

const extraMentionUsers = computed(() => {
  const list: Array<{ name: string, userID: number }> = []
  const name = (comment.Author || '').trim()
  const id = commentAuthorProfileId.value
  if (name && id > 0)
    list.push({ name, userID: id })
  return list
})

const formattedTime = computed(() => {
  return new Date(comment.CommentTime).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

async function sendCommentFunc() {
  try {
    const sendingData = {
      content: commentContent.value,
      userTelephone: userInfo.phone,
      postID: postId,
      pcommentID: comment.PcommentID,
    }

    const res = await sendPComment(sendingData)
    if (res) {
      commentContent.value = ''
      commentButtonIsShow.value = false
      return true
    }
    return false
  }
  catch (error) {
    console.error('Error in sendCommentFunc:', error)
    return false
  }
}

async function deleteFunc() {
  const id = comment.PcommentID
  if (!id)
    return
  const res = await delComment(id)
  if (res) {
    return true
  }
  else {
    return false
  }
}

const deleteDebounced = debounceAsync(async () => {
  const result = await deleteFunc()
  if (!result) {
    showMsg('删除失败')
    return
  }
  root.value?.dispatchEvent(
    new CustomEvent('comment-handle', {
      bubbles: true,
    }),
  )
})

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
      showMsg('评论失败')
      return
    }
    root.value?.dispatchEvent(
      new CustomEvent('comment-handle', {
        bubbles: true,
      }),
    )
  }
  finally {
    commentSubmitting.value = false
  }
}

async function scrollToFirstSubComment() {
  await nextTick()
  const thread = subThreadRef.value
  if (!thread)
    return
  const first = thread.querySelector('.comment-row--sub') as HTMLElement | null
  scrollElementBelowHeader(first ?? thread, {
    behavior: 'smooth',
    extraGap: 12,
  })
}

watch(showSubComment, (open) => {
  if (open)
    void scrollToFirstSubComment()
})

function toggleReply() {
  const opening = !commentButtonIsShow.value
  commentButtonIsShow.value = opening
  // 匿名帖作者已被脱敏为「匿名用户」，不预填 @前缀（避免无效提及）
  if (
    opening
    && !commentContent.value.trim()
    && comment.Author !== '匿名用户'
  ) {
    const prefix = buildMentionPrefix(comment.Author)
    if (prefix)
      commentContent.value = prefix
  }
  // 展开的编辑器滚入可视区：位于屏幕下部时键盘一弹就把它推出视野
  if (opening) {
    void nextTick(() => {
      root.value
        ?.querySelector('.comment-compose')
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }
}

/* eslint-disable vue/no-mutating-props -- 乐观更新父组件持有的响应式评论对象 */
async function like() {
  const prevLiked = comment.IsLiked
  const prevNum = comment.LikeNum
  comment.IsLiked = !comment.IsLiked
  comment.LikeNum += comment.IsLiked ? 1 : -1
  try {
    const res
      = likeMode === 'rating'
        ? await likeRatingComment(comment.PcommentID)
        : await likePostComment(comment.PcommentID, userInfo.phone)
    if (!res) {
      comment.IsLiked = prevLiked
      comment.LikeNum = prevNum
      showMsg('点赞失败')
      return
    }
    root.value?.dispatchEvent(
      new CustomEvent('comment-handle', {
        bubbles: true,
      }),
    )
  }
  catch (e) {
    comment.IsLiked = prevLiked
    comment.LikeNum = prevNum
    console.error(e)
    showMsg('失败了:-(')
  }
}
/* eslint-enable vue/no-mutating-props */
</script>

<template>
  <article ref="root" class="comment-row comment-row--modern">
    <UserAvatar
      class="comment-row__avatar"
      size="compact"
      :src="comment.AuthorAvatar"
      :user-id="commentAuthorProfileId"
      :user-name="comment.Author"
      :user-identity="comment.AuthorIdentity"
    />
    <div class="comment-row__main">
      <header class="comment-row__header">
        <span class="comment-row__author">{{ comment.Author }}</span>
        <time
          class="comment-row__time"
          :datetime="String(comment.CommentTime)"
        >{{ formattedTime }}</time>
        <UserButton
          v-if="userInfo.phone === comment.AuthorTelephone"
          compact
          class="comment-row__actions"
          :no-save="true"
          :is-self="true"
          :show-privacy="false"
          @user-action="deleteDebounced"
        />
      </header>
      <div v-if="$slots['right-extension']" class="rating-display-area">
        <slot name="right-extension" />
      </div>
      <MarkdownContainer
        class="comment-row__body"
        :markdown-content="comment.Content || 'loading'"
        :extra-mention-users="extraMentionUsers"
      />
      <div v-if="commentable" class="comment-row__toolbar">
        <button
          type="button"
          :class="{ 'is-liked': comment.IsLiked }"
          @click="like"
        >
          <Icon :icon="comment.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="14" height="14" />
          <span>{{ comment.IsLiked ? '已赞' : '点赞' }} {{ comment.LikeNum || '' }}</span>
        </button>
        <button type="button" @click="toggleReply">
          <Icon icon="tabler:message-circle" width="14" height="14" />
          <span>{{ commentButtonIsShow ? '取消回复' : '回复' }}</span>
        </button>
        <button
          v-if="comment.SubComments.length"
          type="button"
          @click="showSubComment = !showSubComment"
        >
          <Icon :icon="showSubComment ? 'tabler:chevron-up' : 'tabler:chevron-down'" width="14" height="14" />
          <span>{{ showSubComment ? '收起' : '展开' }} {{ comment.SubComments.length }}</span>
        </button>
      </div>
      <div v-if="commentButtonIsShow && commentable" class="comment-compose">
        <CommentComposer
          v-model="commentContent"
          :submitting="commentSubmitting"
          compact
          placeholder="回复这条评论…"
          @send="submitComment"
        />
      </div>
      <div
        v-if="
          comment.SubComments
            && comment.SubComments.length > 0
            && showSubComment
        "
        ref="subThread"
        class="sub-comments-thread"
      >
        <CCommentCard
          v-for="subComment in comment.SubComments"
          :key="subComment.ccommentID"
          class="w-full"
          :p-comment-id="comment.PcommentID"
          :sub-comment="subComment"
          :post-id="postId"
        />
      </div>
    </div>
  </article>
</template>

<style scoped>
.comment-row--modern {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 16px 0;
  border-bottom: 1px solid var(--color-hr);
}

.comment-row--modern .comment-row__avatar {
  width: 36px;
  flex: 0 0 36px;
}

.comment-row--modern .comment-row__avatar :deep(.user) {
  width: 36px;
  min-height: 36px;
}

.comment-row--modern .comment-row__avatar :deep(.user-avatar) {
  width: 36px;
  height: 36px;
}

.comment-row__main {
  min-width: 0;
  flex: 1;
}

.comment-row--modern .comment-row__header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 22px;
}

.comment-row__author {
  overflow: hidden;
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.comment-row--modern .comment-row__time {
  margin-left: 0;
  font-size: 11px;
}

.comment-row--modern .comment-row__actions {
  display: none;
}

.comment-row--modern:hover .comment-row__actions,
.comment-row--modern:focus-within .comment-row__actions {
  display: block;
}

.comment-row--modern .comment-row__body {
  padding-left: 0;
  margin-top: 4px;
  font-size: 14px;
  line-height: 1.65;
}

.comment-row__toolbar {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 8px;
}

.comment-row__toolbar button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.comment-row__toolbar button:hover {
  color: var(--accent);
}

/* 触屏：楼层操作按钮加高到 40px，避免误触 */
@media (max-width: 768px) {
  .comment-row__toolbar {
    gap: 10px;
  }

  .comment-row__toolbar button {
    min-height: 40px;
    padding: 2px 4px;
  }
}

.comment-row__toolbar button.is-liked {
  color: var(--color-like);
}

.comment-row--modern .comment-compose {
  margin-top: 10px;
}

.comment-row--modern .sub-comments-thread {
  margin-left: 0;
  padding-left: 12px;
  background: transparent;
  border-left: 1px solid var(--color-border-strong);
}
</style>
