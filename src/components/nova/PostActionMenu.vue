<script setup lang="ts">
import type { Post } from '@/types/post'
import UserButton from '@/components/UserButton.vue'
import { usePostActions } from '@/composables/usePostActions'

const props = defineProps<{ post: Post }>()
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
    :is-self="isSelf"
    :is-private="!!post.IsPrivate"
    :can-pin="canPinPost"
    :is-pinned="!!post.IsPinned"
    @user-action="handleUserActionDebounce"
  />
</template>
