<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { checkUserVoted, submitVote } from '@/api/vote/vote'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const props = withDefaults(
  defineProps<{
    postID: number
    /** muted：信息流卡片；prominent：帖子详情 */
    variant?: 'muted' | 'prominent'
  }>(),
  { variant: 'muted' },
)

const emit = defineEmits<{
  voted: [voted: boolean]
}>()

const { userInfo } = useUserStore()
const voted = ref(false)
const checking = ref(true)
const submitting = ref(false)

async function loadVotedState() {
  if (!props.postID) {
    checking.value = false
    voted.value = false
    return
  }
  checking.value = true
  try {
    voted.value = await checkUserVoted(props.postID, userInfo.phone)
  }
  catch (e) {
    console.error(e)
    voted.value = false
  }
  finally {
    checking.value = false
  }
}

onMounted(() => {
  void loadVotedState()
})

watch(() => props.postID, () => {
  void loadVotedState()
})

async function handleVote(event: Event) {
  event.preventDefault()
  event.stopPropagation()
  if (!props.postID || submitting.value || checking.value)
    return
  submitting.value = true
  try {
    const { ok, msg, voted: nextVoted } = await submitVote(props.postID, userInfo.phone)
    showMsg(msg)
    if (ok) {
      voted.value = nextVoted
      emit('voted', nextVoted)
    }
  }
  catch (e) {
    console.error(e)
    showMsg('投票失败')
  }
  finally {
    submitting.value = false
  }
}

const label = computed(() => {
  if (checking.value)
    return '…'
  if (submitting.value)
    return '提交中'
  if (voted.value)
    return '已投票'
  return '投票'
})

const icon = computed(() => (voted.value ? 'tabler:circle-check' : 'tabler:chart-bar'))
</script>

<template>
  <button
    type="button"
    class="vote-link"
    :class="[
      variant === 'prominent' ? 'vote-link--prominent' : 'vote-link--muted',
      {
        'vote-link--voted': voted,
        'vote-link--busy': checking || submitting,
      },
    ]"
    :disabled="!postID || checking || submitting"
    :aria-pressed="voted"
    @click="handleVote"
  >
    <Icon :icon="icon" width="15" height="15" aria-hidden="true" />
    {{ label }}
  </button>
</template>

<style scoped>
/* svg 是 flex item，固定尺寸防容器压缩（否则图标被压扁/消失） */
.vote-link svg {
  width: 15px;
  height: 15px;
  flex: none;
}
</style>
