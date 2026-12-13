<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { usePostActions } from '@/composables/usePostActions'

const props = defineProps<{ post: Post }>()
const { like } = usePostActions({ post: () => props.post })
</script>

<template>
  <button
    type="button"
    class="post-like-button"
    :class="{ 'post-like-button--on': post.IsLiked }"
    :aria-pressed="!!post.IsLiked"
    aria-label="点赞"
    @click.stop.prevent="like"
  >
    <Icon :icon="post.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="15" height="15" />
    <span>{{ post.Like < 0 ? 0 : post.Like }}</span>
  </button>
</template>

<style scoped>
.post-like-button {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}

.post-like-button--on {
  color: var(--nova-danger, #dc2846);
}
</style>
