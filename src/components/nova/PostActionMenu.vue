<script setup lang="ts">
import type { Post } from '@/types/post'
import UserButton from '@/components/UserButton.vue'
import { usePostActions } from '@/composables/usePostActions'

const props = defineProps<{
  post: Post
  /** 只显示「收藏」（卡片页脚用） */
  saveOnly?: boolean
  /** 不显示「收藏」（卡片右上角只留自己的置顶 / 私密 / 删除） */
  hideSave?: boolean
}>()
const emit = defineEmits<{
  pinChange: [pinned: boolean]
  deleted: [post: Post]
}>()

const { isSelf, canPinPost, handleUserActionDebounce } = usePostActions({
  post: () => props.post,
  onPinChange: pinned => emit('pinChange', pinned),
  onDelete: post => emit('deleted', post),
})
</script>

<template>
  <UserButton
    compact
    :is-saved="post.IsSaved"
    :is-self="saveOnly ? false : isSelf"
    :is-private="!!post.IsPrivate"
    :can-pin="saveOnly ? false : canPinPost"
    :is-pinned="!!post.IsPinned"
    :no-save="hideSave"
    @user-action="handleUserActionDebounce"
  />
</template>
