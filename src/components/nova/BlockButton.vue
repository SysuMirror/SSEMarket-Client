<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'

const props = defineProps<{ userId: number, userName?: string, compact?: boolean }>()
const emit = defineEmits<{ blocked: [userId: number], unblocked: [userId: number] }>()

const { isBlocked, blockUser, unblockUser } = useBlockedUsers()
const confirming = ref(false)
const blocked = computed(() => isBlocked(props.userId))
let timer: number | undefined

function onClick() {
  if (blocked.value) {
    unblockUser(props.userId)
    emit('unblocked', props.userId)
    return
  }
  // 第一次点只是进入确认态，3 秒内再点一次才真正屏蔽（不用系统弹窗）
  if (!confirming.value) {
    confirming.value = true
    timer = window.setTimeout(() => {
      confirming.value = false
    }, 3000)
    return
  }
  window.clearTimeout(timer)
  confirming.value = false
  blockUser(props.userId, props.userName || '')
  emit('blocked', props.userId)
}

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <button
    type="button"
    class="block-btn"
    :class="{ 'block-btn--compact': compact, 'block-btn--confirm': confirming, 'block-btn--on': blocked }"
    :aria-label="blocked ? `取消屏蔽 ${userName || '该用户'}` : `屏蔽 ${userName || '该用户'}`"
    :title="blocked ? '已屏蔽，点击取消' : '屏蔽后不再看到该用户的帖子'"
    @click.stop.prevent="onClick"
  >
    <Icon :icon="blocked ? 'tabler:user-off' : 'tabler:user-x'" width="15" height="15" aria-hidden="true" />
    <span v-if="!compact" class="block-btn__label">{{ blocked ? '已屏蔽' : confirming ? '再点一次确认' : '屏蔽' }}</span>
  </button>
</template>

<style scoped>
.block-btn {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}

.block-btn:hover {
  background: var(--color-hover);
  color: var(--color-text);
}

.block-btn--compact {
  width: 32px;
  min-width: 32px;
  padding: 0;
  justify-content: center;
}

.block-btn--confirm,
.block-btn--confirm:hover {
  border-color: var(--color-error);
  background: var(--color-error-soft);
  color: var(--color-error);
}

.block-btn--on {
  color: var(--color-text-muted);
}

@media (max-width: 768px) {
  .block-btn,
  .block-btn--compact {
    min-height: 40px;
  }

  .block-btn--compact {
    width: 40px;
    min-width: 40px;
  }
}
</style>
