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
 * - 完成态（done/error/停止）：切回重型 MarkdownContainer（KaTeX/代码高亮/音乐视频卡等完整交互）；
 *   切换瞬间用轻渲染末帧高度做 min-height 钉扎，重型容器首帧后平滑释放，避免整段替换的高度跳变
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

/**
 * 追赶定时器的唯一句柄：只在流式期间存活。
 * 卸载与流式结束都必须清掉，否则每条消息泄漏一个 40ms interval，长会话切换后累积。
 */
let chaseTimer: ReturnType<typeof setInterval> | null = null

function stopChase() {
  if (chaseTimer !== null) {
    clearInterval(chaseTimer)
    chaseTimer = null
  }
}

function startChase() {
  if (chaseTimer !== null)
    return
  chaseTimer = setInterval(chaseTick, 40)
}

/** 追赶步长：落后越多越快，末端减速收尾 */
function chaseStep(remaining: number): number {
  return Math.max(3, Math.ceil(remaining / 8))
}

function chaseTick() {
  const total = props.text.length
  if (props.status !== 'streaming') {
    shownLen.value = total
    stopChase()
    return
  }
  if (shownLen.value < total)
    shownLen.value = Math.min(total, shownLen.value + chaseStep(total - shownLen.value))
}

// 只有流式中的消息需要定时器；历史消息（挂载即完成态）不启动，避免空转
if (props.status === 'streaming')
  startChase()

onBeforeUnmount(stopChase)

/** 闭合块渲染缓存：内容不变不重解析（长回答的卡顿根源就是整段重解析） */
const blockCache = new Map<string, string>()

interface StreamBlock {
  html: string
  /** 活跃块（仍在增长的最后一块） */
  live: boolean
}

/** 分块渲染：模板按 key 逐块 diff，闭合块 DOM 稳定（动画只播一次、不随每帧重建） */
const blocks = computed<StreamBlock[]>(() => {
  if (props.status !== 'streaming')
    return [] // 完成态由重型容器接管
  const full = props.text.slice(0, shownLen.value)
  const parts = full.split(/\n{2,}/).filter(part => part.trim().length > 0)
  return parts.map((part, index) => {
    let html = blockCache.get(part)
    if (html === undefined) {
      html = sanitize(md.render(part))
      blockCache.set(part, html)
    }
    return { html, live: index === parts.length - 1 }
  })
})

/** 轻渲染根元素：完成切换前在这里量取末帧高度 */
const lightEl = ref<HTMLElement | null>(null)

/** 完成切换的高度钉扎：先钉住轻渲染末帧高度，重型容器首帧后回落到 0（回落走过渡，不瞬跳） */
const pinnedHeight = ref(0)
const shellStyle = computed(() => ({ minHeight: `${pinnedHeight.value}px` }))

/** 完成态：切回重型容器（一次性格式重挂载，获得完整交互） */
const useHeavy = computed(() => props.status !== 'streaming')

// 进入完成态：追满 + 钉高度 + 通知滚动
watch(() => props.status, (status) => {
  if (status !== 'streaming') {
    stopChase()
    // 趁轻渲染 DOM 还挂在树上，量取末帧高度钉住切换前后的容器高度
    pinnedHeight.value = lightEl.value?.offsetHeight ?? 0
    shownLen.value = props.text.length
    void nextTick(() => {
      emit('rendered')
      // 重型容器已随本帧挂载，下一帧释放钉扎；高度差由 min-height 过渡平滑吸收
      requestAnimationFrame(() => {
        pinnedHeight.value = 0
      })
    })
  }
  else {
    startChase()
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
    class="stream-surface"
    :style="shellStyle"
    variant="chat"
    :markdown-content="props.text"
    open-links-in-new-tab
  />
  <div
    v-else
    ref="lightEl"
    class="stream-md markdown-body markdown-body--chat"
    :style="shellStyle"
  >
    <div
      v-for="(block, index) in blocks"
      :key="index"
      class="stream-block"
      :class="{ 'stream-live': block.live }"
      v-html="block.html"
    />
  </div>
</template>

<style scoped lang="scss">
/* 释放高度钉扎：重型容器与轻渲染末帧的高度差走短过渡，不瞬跳 */
.stream-surface {
  transition: min-height 0.18s ease;
}

/* 块级淡入：新闭合块轻微滑入浮现；v-for 按 key diff，块 DOM 稳定后动画不会重播 */
.stream-md :deep(.stream-block) {
  animation: stream-block-in 0.22s ease;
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
