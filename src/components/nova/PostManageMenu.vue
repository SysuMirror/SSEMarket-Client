<script setup lang="ts">
import type { PostAction } from '@/composables/usePostActions'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { onBeforeUnmount, ref, watch } from 'vue'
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

const open = ref(false)
const root = ref<HTMLElement | null>(null)

function onDocumentPointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node))
    open.value = false
}

watch(open, (isOpen) => {
  if (isOpen)
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
  else
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
})

function onAction(action: PostAction) {
  open.value = false
  handleUserActionDebounce(action)
}
</script>

<template>
  <div v-if="isSelf" ref="root" class="post-manage" @click.stop>
    <button
      type="button"
      class="post-manage__trigger"
      :aria-expanded="open"
      aria-label="管理这条帖子"
      @click="open = !open"
    >
      <Icon icon="tabler:dots" width="16" height="16" aria-hidden="true" />
    </button>
    <div v-if="open" class="post-manage__menu">
      <UserButton
        :is-saved="false"
        no-save
        :is-self="true"
        :is-private="!!post.IsPrivate"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="onAction"
      />
    </div>
  </div>
</template>

<style scoped>
.post-manage {
  position: relative;
}

.post-manage__trigger {
  display: grid;
  width: 32px;
  height: 32px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgba(15, 23, 42, 0.55);
  color: #fff;
  cursor: pointer;
}

.post-manage__trigger:hover,
.post-manage__trigger:focus-visible {
  background: rgba(15, 23, 42, 0.78);
}

.post-manage__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 5;
  padding: 4px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-card);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
}

.post-manage__menu :deep(.user-buttons) {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
}

.post-manage__menu :deep(.user-buttons__btn) {
  width: auto;
  min-width: 112px;
  min-height: 40px;
  justify-content: flex-start;
  gap: 8px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13px;
  white-space: nowrap;
}

/* 菜单里必须带文字：「置顶 / 设为仅自己可见 / 删除」光看图标认不出来 */
.post-manage__menu :deep(.user-buttons__label) {
  display: inline;
}

/* 鼠标设备上只有悬停 / 聚焦卡片时才露出入口，触屏上始终可见 */
@media (hover: hover) and (pointer: fine) {
  .post-manage {
    opacity: 0;
    transition: opacity 150ms ease;
  }

  .post-manage:focus-within {
    opacity: 1;
  }
}

@media (max-width: 768px) {
  .post-manage__trigger {
    width: 36px;
    height: 36px;
  }
}
</style>
