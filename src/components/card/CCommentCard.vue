<script setup lang="ts">
import type { StaffAlias } from '@/api/staff/staff'
import type { SubComment } from '@/types/comment'
import { Icon } from '@iconify/vue'
import {
  computed,
  defineAsyncComponent,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  delCcomment,
  sendPComment,
} from '@/api/editPostAndComment/editComment'
import { likeCommentComment } from '@/api/SaveAndLike/SaveAndLike'
import { fetchThreadStaffAliases } from '@/composables/useStaffAliases'

import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { buildMentionPrefix } from '@/utils/mention'
import CommentComposer from '../comment/CommentComposer.vue'
import StaffReplyToggle from '../comment/StaffReplyToggle.vue'

import MarkdownContainer from '../MarkdownContainer.vue'
import { showMsg } from '../MessageBox'
import UserAvatar from '../UserAvatar.vue'

const { subComment, pCommentId, postId } = defineProps<{
  subComment: SubComment
  pCommentId: number
  postId: number
}>()

const UserButton = defineAsyncComponent(() => import('../UserButton.vue'))

const commentButtonIsShow = ref(false)
const commentContent = ref('')
const commentSubmitting = ref(false)

/* 「以职位身份回复」：仅被 @ 的开发人员会拿到非空 aliases（普通用户恒空，UI 不渲染） */
const staffAliases = ref<StaffAlias[]>([])
const staffReplyAs = ref(0)

watch(commentButtonIsShow, async (open) => {
  if (!open || staffAliases.value.length > 0)
    return
  staffAliases.value = await fetchThreadStaffAliases(postId)
})

const { userInfo } = useUserStore()

/** 是否显示删除入口：优先服务端 IsOwn（职位身份回复时 phone 判不出本人），否则退回 phone 比对 */
const canManageSubComment = computed(
  () =>
    subComment.isOwn === true || subComment.authorTelephone === userInfo.phone,
)

const subCommentAuthorProfileId = computed(() => {
  const s = subComment as SubComment & {
    AuthorID?: number
    author_id?: number
  }
  const n = Number(s.authorID ?? s.AuthorID ?? s.author_id)
  if (Number.isFinite(n) && n > 0)
    return n
  return 0
})

const extraMentionUsers = computed(() => {
  const list: Array<{ name: string, userID: number }> = []
  const name = (subComment.author || '').trim()
  const id = subCommentAuthorProfileId.value
  if (name && id > 0)
    list.push({ name, userID: id })
  return list
})

const formattedTime = computed(() => {
  return new Date(subComment.commentTime).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

const replyTargetLabel = computed(() => {
  if (!Object.prototype.hasOwnProperty.call(subComment, 'userTargetName'))
    return ''
  return subComment.userTargetName || '层主'
})

const root = useTemplateRef('root')

async function sendCommentFunc() {
  try {
    const sendingData = {
      content: commentContent.value,
      userTelephone: userInfo.phone,
      postID: postId,
      pcommentID: pCommentId,
      userTargetName: subComment.author,
      ccommentID: subComment.ccommentID,
      asStaffUserID: staffReplyAs.value,
      targetUserID: subCommentAuthorProfileId.value,
    }

    const res = await sendPComment(sendingData)
    if (res) {
      commentContent.value = ''
      commentButtonIsShow.value = false
      staffReplyAs.value = 0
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
  const id = subComment.ccommentID
  const res = await delCcomment(id)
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
    showMsg('请输入回复内容')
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

/* eslint-disable vue/no-mutating-props -- 乐观更新父组件持有的响应式子评论对象 */
async function like() {
  const prevLiked = subComment.isLiked
  const prevNum = subComment.likeNum
  subComment.isLiked = !subComment.isLiked
  subComment.likeNum += subComment.isLiked ? 1 : -1
  try {
    const res = await likeCommentComment(subComment.ccommentID, userInfo.phone)
    if (!res) {
      subComment.isLiked = prevLiked
      subComment.likeNum = prevNum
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
    subComment.isLiked = prevLiked
    subComment.likeNum = prevNum
    console.error(e)
    showMsg('失败了:-(')
  }
}
/* eslint-enable vue/no-mutating-props */

function toggleReply() {
  const opening = !commentButtonIsShow.value
  commentButtonIsShow.value = opening
  // 匿名帖作者已被脱敏为「匿名用户」，不预填 @前缀（避免无效提及）
  if (
    opening
    && !commentContent.value.trim()
    && subComment.author !== '匿名用户'
  ) {
    const prefix = buildMentionPrefix(subComment.author)
    if (prefix)
      commentContent.value = prefix
  }
}
</script>

<template>
  <article ref="root" class="comment-row comment-row--modern comment-row--sub">
    <UserAvatar
      class="comment-row__avatar"
      size="compact"
      :src="subComment.authorAvatar"
      :user-id="subCommentAuthorProfileId"
      :user-name="subComment.author"
      :user-identity="subComment.authorIdentity"
    />
    <div class="comment-row__main">
      <header class="comment-row__header">
        <span class="comment-row__author">{{ subComment.author }}</span>
        <span v-if="replyTargetLabel" class="comment-row__reply-label">回复 {{ replyTargetLabel }}</span>
        <time
          class="comment-row__time"
          :datetime="String(subComment.commentTime)"
        >{{ formattedTime }}</time>
        <UserButton
          v-if="canManageSubComment"
          compact
          class="comment-row__actions"
          :no-save="true"
          :is-self="true"
          :show-privacy="false"
          @user-action="deleteDebounced"
        />
      </header>
      <MarkdownContainer
        class="comment-row__body"
        :markdown-content="subComment.content || 'loading'"
        :extra-mention-users="extraMentionUsers"
      />
      <div class="comment-row__toolbar">
        <button
          type="button"
          :class="{ 'is-liked': subComment.isLiked }"
          @click="like"
        >
          <Icon :icon="subComment.isLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="13" height="13" />
          <span>{{ subComment.isLiked ? '已赞' : '点赞' }} {{ subComment.likeNum || '' }}</span>
        </button>
        <button type="button" @click="toggleReply">
          <Icon icon="tabler:message-circle" width="13" height="13" />
          <span>{{ commentButtonIsShow ? '取消回复' : '回复' }}</span>
        </button>
      </div>
      <div v-if="commentButtonIsShow" class="comment-compose">
        <StaffReplyToggle v-model="staffReplyAs" :aliases="staffAliases" />
        <CommentComposer
          v-model="commentContent"
          :submitting="commentSubmitting"
          compact
          placeholder="回复 TA…"
          @send="submitComment"
        />
      </div>
      <slot name="showComment" />
    </div>
  </article>
</template>

<style scoped>
.comment-row--sub {
  gap: 8px;
  padding: 12px 0;
}

.comment-row--sub .comment-row__avatar {
  width: 28px;
  flex-basis: 28px;
}

.comment-row--sub .comment-row__avatar :deep(.user) {
  width: 28px;
  min-height: 28px;
}

.comment-row--sub .comment-row__avatar :deep(.user-avatar) {
  width: 28px;
  height: 28px;
}

.comment-row--sub .comment-row__header {
  gap: 6px;
  min-height: 20px;
}

.comment-row--sub .comment-row__body {
  margin-top: 3px;
  padding-left: 0;
  font-size: 13px;
  line-height: 1.65;
}

.comment-row--sub .comment-row__toolbar {
  gap: 16px;
  margin-top: 6px;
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
  min-height: 26px;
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

.comment-row__toolbar button.is-liked {
  color: var(--color-like);
}

.comment-row--modern .comment-row__reply-label {
  padding: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 11px;
}

.comment-row--modern .comment-row__time {
  margin-left: 0;
  font-size: 10px;
}
</style>
