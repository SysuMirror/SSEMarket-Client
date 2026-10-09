<script setup lang="ts">
import type { AssistantStatus } from '@/composables/useOpsAgentStream'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import MarkdownContainer from '@/components/MarkdownContainer.vue'

/**
 * 流式 Markdown 展示壳（纯展示，不涉业务协议）：
 * SSE 高频帧会让 v-html 整段替换 DOM，造成闪烁/重排/滚动跳动。
 * 这里把高频文本节流合帧（约 90ms 一帧）再交给 MarkdownContainer，
 * 结束态（done / error / 停止）立即冲刷，保证收尾文本完整不丢字。
 */
const props = defineProps<{
  text: string
  status: AssistantStatus
}>()

/** 节流写入落在真实 DOM 后通知父层（用于自动滚动跟手，纯展示事件） */
const emit = defineEmits<{
  (e: 'rendered'): void
}>()

const THROTTLE_MS = 90

/** 实际渲染的文本快照 */
const shown = ref(props.text)
let timer: ReturnType<typeof setTimeout> | null = null

function flush() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  shown.value = props.text
}

watch(() => props.text, () => {
  // 非流式状态（历史消息/最终帧）直接同步，不引入延迟
  if (props.status !== 'streaming') {
    flush()
    return
  }
  if (timer)
    return
  timer = setTimeout(() => {
    timer = null
    shown.value = props.text
    // 延迟写入发生在父层 nextTick 滚动之后，需补一次通知让滚动跟上
    void nextTick(() => emit('rendered'))
  }, THROTTLE_MS)
})

watch(() => props.status, (status) => {
  if (status !== 'streaming')
    flush()
})

onBeforeUnmount(() => {
  if (timer)
    clearTimeout(timer)
})
</script>

<template>
  <MarkdownContainer
    variant="chat"
    :markdown-content="shown"
    open-links-in-new-tab
  />
</template>
