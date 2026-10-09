<script setup lang="ts">
import type { AssistantStatus } from '@/composables/useOpsAgentStream'
import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import MarkdownContainer from '@/components/MarkdownContainer.vue'

/**
 * 流式 Markdown 渲染壳（纯展示，业务协议不变）：
 * - 流式期间：轻量增量渲染——匀速追赶缓冲把突发 token 变成匀速文字流；
 *   按空行分块，闭合块解析结果缓存（不再整段重排），活跃块每帧重渲染 + 尾部渐隐（文字从左向右浮现）
 * - 完成态（done/error/停止）：切回重型 MarkdownContainer（KaTeX/代码高亮/音乐视频卡等完整交互）
 * - 轻渲染同样过 DOMPurify（AI 内容不可信）
 */
const props = defineProps<{
  text: string
  status: AssistantStatus
}>()

const emit = defineEmits<{
  (e: 'rendered'): void
}>()

const md: MarkdownIt = new MarkdownIt({ html: false, linkify: true, breaks: true })
const sanitize = (html: string) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } })

/** 实际已展示的字符数（向 props.text.length 匀速追赶） */
const shownLen = ref(0)
let chaseTimer: ReturnType<typeof setInterval> | null = null
let revealTimer: ReturnType<typeof setTimeout> | null = null

/** 追赶步长：落后越多越快，末端减速收尾 */
function chaseStep(remaining: number): number {
  return Math.max(3, Math.ceil(remaining / 8))
}

const chase = setInterval(() => {
  const total = props.text.length
  if (props.status !== 'streaming') {
    shownLen.value = total
    return
  }
  if (shownLen.value < total)
    shownLen.value = Math.min(total, shownLen.value + chaseStep(total - shownLen.value))
}, 40)

onBeforeUnmount(() => {
  if (chaseTimer !== null)
    clearInterval(chaseTimer)
  if (revealTimer !== null)
    clearTimeout(revealTimer)
})

/** 闭合块渲染缓存：内容不变不重解析（长回答的卡顿根源就是整段重解析） */
const blockCache = new Map<string, string>()

const renderedHtml = computed(() => {
  const full = props.text.slice(0, shownLen.value)
  if (props.status !== 'streaming')
    return '' // 完成态由重型容器接管

  const parts = full.split(/\n{2,}/).filter(part => part.trim().length > 0)
  const out: string[] = []
  parts.forEach((part, index) => {
    const isLast = index === parts.length - 1
    if (!isLast || props.status !== 'streaming') {
      let html = blockCache.get(part)
      if (html === undefined) {
        html = sanitize(md.render(part))
        blockCache.set(part, html)
      }
      out.push(`<div class="stream-block">${html}</div>`)
    }
    else {
      // 活跃块：每帧重渲染 + 尾部渐隐（新文字从右侧浮现的观感）
      out.push(`<div class="stream-block stream-live">${sanitize(md.render(part))}</div>`)
    }
  })
  return out.join('')
})

/** 完成态：切回重型容器（一次性格式重挂载，获得完整交互） */
const useHeavy = computed(() => props.status !== 'streaming')

// 进入完成态：追满 + 通知滚动
watch(() => props.status, (status) => {
  if (status !== 'streaming') {
    shownLen.value = props.text.length
    void nextTick(() => emit('rendered'))
  }
})

// 流式期间每帧推进后也通知滚动跟手
watch(shownLen, () => {
  if (props.status === 'streaming')
    emit('rendered')
})
</script>

<template>
  <MarkdownContainer
    v-if="useHeavy"
    variant="chat"
    :markdown-content="props.text"
    open-links-in-new-tab
  />
  <div
    v-else
    class="stream-md markdown-body markdown-body--chat"
    v-html="renderedHtml"
  />
</template>

<style scoped lang="scss">
/* 块级淡入：新闭合块从左侧轻微滑入浮现（每个块只动画一次，不闪烁） */
.stream-md :deep(.stream-block) {
  animation: stream-block-in 0.22s ease;
}

/* 活跃块尾部渐隐：新文字从右缘浮现 */
.stream-md :deep(.stream-live) {
  -webkit-mask-image: linear-gradient(90deg, #000 90%, rgba(0, 0, 0, 0.25) 100%);
  mask-image: linear-gradient(90deg, #000 90%, rgba(0, 0, 0, 0.25) 100%);
}

@keyframes stream-block-in {
  from {
    opacity: 0;
    transform: translateX(-6px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
