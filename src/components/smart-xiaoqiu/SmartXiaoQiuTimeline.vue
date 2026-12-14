<script setup lang="ts">
import type {
  TimelineAssistant,
  TimelineItem,
  TimelinePostDraft,
  TimelineStep,
  TimelineUser,
} from '@/composables/useOpsAgentStream'
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import PostDraftCard from './PostDraftCard.vue'
import StreamMarkdown from './StreamMarkdown.vue'

const props = defineProps<{
  items: TimelineItem[]
  /** runId → 用户已提交的评分（1 赞 / -1 踩），用于回显按钮态 */
  ratings?: Record<string, 1 | -1>
  /** 是否正在流式生成（纯展示用：驱动"思考中"占位气泡） */
  streaming?: boolean
  speechAvailable?: boolean
  replayId?: string
}>()

const emit = defineEmits<{
  (e: 'draftUpdate', item: TimelinePostDraft): void
  (e: 'feedback', runId: string, rating: 1 | -1): void
  (e: 'replay', id: string, text: string): void
  (e: 'rendered'): void
  (e: 'retry', item: TimelineUser): void
}>()

const xiaoQiuAvatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

interface TimelineTurn {
  id: string
  user?: TimelineUser
  steps: TimelineStep[]
  assistant?: TimelineAssistant
  drafts: TimelinePostDraft[]
}

function markdownForAssistant(raw: string) {
  return raw.replace(/post:\/\/(\d+)/gi, (_, id: string) => `[帖子 #${id}](/postdetail/${id})`)
}

function stripStepLabel(label: string) {
  return label.replace(/^【|】$/g, '')
}

/** 展示层时间清洗：上游截断可能残留"9:46:"这类尾随冒号，规整为 H:MM */
function displayTime(raw: string) {
  if (!raw)
    return ''
  const seg = raw.trim().split(':').filter(s => s !== '')
  if (seg.length < 2)
    return seg.join(':')
  return `${seg[0]}:${seg[1]}`
}

const turns = computed(() => {
  const out: TimelineTurn[] = []
  let current: TimelineTurn | null = null

  for (const item of props.items) {
    if (item.kind === 'meta')
      continue

    if (item.kind === 'user') {
      current = { id: item.id, user: item, steps: [], drafts: [] }
      out.push(current)
      continue
    }

    if (!current) {
      current = { id: `turn-${item.id}`, steps: [], drafts: [] }
      out.push(current)
    }

    if (item.kind === 'step')
      current.steps.push(item)
    else if (item.kind === 'assistant')
      current.assistant = item
    else if (item.kind === 'post_draft')
      current.drafts.push(item)
  }

  return out
})

const lastTurnId = computed(() => {
  const list = turns.value
  return list.length > 0 ? list[list.length - 1].id : ''
})

/** 首帧到达前的空窗：流式已开始，但末回合还没有任何步骤卡/回复内容 → 显示"思考中"占位 */
const showThinking = computed(() => {
  if (!props.streaming)
    return false
  const last = turns.value[turns.value.length - 1]
  return !last || (!last.assistant && last.steps.length === 0)
})

function showThinkingTail(turn: TimelineTurn) {
  return showThinking.value && turn.id === lastTurnId.value && !turn.assistant
}

const openStep = ref<Record<string, boolean>>({})

function toggleStep(id: string, collapsed: boolean) {
  openStep.value = { ...openStep.value, [id]: collapsed ? true : !openStep.value[id] }
}

function stepExpanded(id: string, collapsed: boolean) {
  if (collapsed)
    return openStep.value[id] === true
  return openStep.value[id] !== false
}

function isThinking(text: string, status: TimelineAssistant['status']) {
  return status === 'streaming' && (text === '小秋在想一下…' || text.trim() === '')
}

function isFailedUser(u: TimelineUser) {
  return u.status === 'failed'
}

/** 中断收尾：正文下方灰色小字轻标注回复可能不完整 */
function isInterruptedStatus(status: TimelineAssistant['status']) {
  return status === 'interrupted'
}

function onDraftUpdate(updated: TimelinePostDraft) {
  emit('draftUpdate', updated)
}

function canRate(a: TimelineAssistant | undefined): boolean {
  return !!a && a.status === 'done' && !!a.runId && !a.text.includes('该操作需要审批')
}
</script>

<template>
  <div class="timeline">
    <article
      v-for="turn in turns"
      :key="turn.id"
      class="turn"
    >
      <!-- 用户消息：时间收进气泡内右下角，气泡贴合内容；发送失败时弱化并提供行内重试 -->
      <div v-if="turn.user" class="user-row">
        <div class="user-stack">
          <div class="user-bubble" :class="{ failed: isFailedUser(turn.user) }">
            <p class="user-text">
              {{ turn.user.text }}
            </p>
            <time v-if="turn.user.time" class="user-time">{{ displayTime(turn.user.time) }}</time>
          </div>
          <button
            v-if="isFailedUser(turn.user)"
            type="button"
            class="user-retry"
            aria-label="重新发送这条消息"
            @click="emit('retry', turn.user)"
          >
            <Icon icon="tabler:refresh" width="12" height="12" aria-hidden="true" />
            重试
          </button>
        </div>
      </div>

      <div
        v-if="turn.steps.length || turn.assistant || showThinkingTail(turn)"
        class="agent-row"
      >
        <div class="agent-avatar" aria-hidden="true">
          <img :src="xiaoQiuAvatarUrl" alt="" width="36" height="36">
        </div>

        <div class="agent-content">
          <div class="agent-head">
            <span class="agent-name">小秋</span>
            <span
              v-if="turn.assistant?.status === 'streaming' && !isThinking(turn.assistant.text, turn.assistant.status)"
              class="live-dot"
            >
              回复中
            </span>
          </div>

          <div
            v-for="step in turn.steps"
            :key="step.id"
            class="step-card"
            :class="{ streaming: step.status === 'streaming', done: step.status === 'done' }"
          >
            <button
              type="button"
              class="step-toggle"
              :aria-expanded="stepExpanded(step.id, step.collapsed)"
              @click="toggleStep(step.id, step.collapsed)"
            >
              <span class="step-icon" aria-hidden="true">
                <Icon
                  :icon="stepExpanded(step.id, step.collapsed) ? 'tabler:chevron-down' : 'tabler:chevron-right'"
                  width="14"
                  height="14"
                />
              </span>
              <span class="step-label">{{ stripStepLabel(step.label) }}</span>
              <span class="step-badge" :class="{ live: step.status === 'streaming' }">
                {{ step.status === 'streaming' ? '处理中' : '中间步骤' }}
              </span>
            </button>
            <div
              v-show="stepExpanded(step.id, step.collapsed)"
              class="step-body"
            >
              <StreamMarkdown
                v-if="step.text"
                :text="markdownForAssistant(step.text)"
                :status="step.status"
                @rendered="emit('rendered')"
              />
              <span v-else class="placeholder">正在整理信息…</span>
            </div>
          </div>

          <!-- 首个 token 到达前的"思考中"占位：与回复气泡同款外观，到达后无缝切换 -->
          <div
            v-if="showThinkingTail(turn)"
            class="assistant-bubble thinking streaming"
            role="status"
            aria-label="小秋正在思考"
          >
            <div class="typing">
              <span /><span /><span />
            </div>
          </div>

          <div
            v-else-if="turn.assistant"
            class="assistant-bubble"
            :class="{
              streaming: turn.assistant.status === 'streaming',
              error: turn.assistant.status === 'error',
              thinking: isThinking(turn.assistant.text, turn.assistant.status),
            }"
          >
            <div v-if="isThinking(turn.assistant.text, turn.assistant.status)" class="typing">
              <span /><span /><span />
            </div>
            <StreamMarkdown
              v-else-if="turn.assistant.text"
              :text="markdownForAssistant(turn.assistant.text)"
              :status="turn.assistant.status"
              @rendered="emit('rendered')"
            />
            <!-- 中断收尾：正文下方灰色小字轻标注，不做强调 -->
            <p v-if="isInterruptedStatus(turn.assistant.status)" class="interrupt-note">
              回复可能不完整
            </p>
            <!-- 气泡内页脚：时间在左、赞踩收进右下，紧凑排列；流式中不渲染避免抖动 -->
            <div
              v-if="turn.assistant.status !== 'streaming' && (turn.assistant.time || canRate(turn.assistant) || (props.speechAvailable && turn.assistant.status === 'done' && turn.assistant.text.trim()))"
              class="bubble-foot"
            >
              <time v-if="turn.assistant.time" class="bubble-time">{{ displayTime(turn.assistant.time) }}</time>
              <div v-if="canRate(turn.assistant) || (props.speechAvailable && turn.assistant.status === 'done' && turn.assistant.text.trim())" class="rate-row">
                <button
                  v-if="canRate(turn.assistant)"
                  type="button"
                  class="rate-btn"
                  :class="{ on: props.ratings?.[turn.assistant!.runId!] === 1 }"
                  :aria-pressed="props.ratings?.[turn.assistant!.runId!] === 1"
                  :aria-label="props.ratings?.[turn.assistant!.runId!] === 1 ? '已标记有帮助' : '标记为有帮助'"
                  title="有帮助"
                  @click="emit('feedback', turn.assistant!.runId!, 1)"
                >
                  <Icon icon="tabler:thumb-up" width="14" height="14" aria-hidden="true" />
                </button>
                <button
                  v-if="canRate(turn.assistant)"
                  type="button"
                  class="rate-btn"
                  :class="{ on: props.ratings?.[turn.assistant!.runId!] === -1 }"
                  :aria-pressed="props.ratings?.[turn.assistant!.runId!] === -1"
                  :aria-label="props.ratings?.[turn.assistant!.runId!] === -1 ? '已标记需要改进' : '标记为需要改进'"
                  title="需要改进"
                  @click="emit('feedback', turn.assistant!.runId!, -1)"
                >
                  <Icon class="rate-btn__flip" icon="tabler:thumb-down" width="14" height="14" aria-hidden="true" />
                </button>
                <button
                  v-if="props.speechAvailable && turn.assistant.status === 'done' && turn.assistant.text.trim()"
                  type="button"
                  class="rate-btn"
                  :class="{ on: props.replayId === turn.assistant.id }"
                  :aria-pressed="props.replayId === turn.assistant.id"
                  :aria-label="props.replayId === turn.assistant.id ? '停止朗读' : '重新合成并朗读这条回复'"
                  :title="props.replayId === turn.assistant.id ? '停止朗读' : '重新合成并朗读这条回复'"
                  @click="emit('replay', turn.assistant.id, turn.assistant.text)"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <PostDraftCard
            v-for="draft in turn.drafts"
            :key="draft.id"
            :item="draft"
            @update="onDraftUpdate"
          />
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 4px 0 12px;
}

.turn {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* —— 用户消息：主题色 soft 底气泡，右对齐，时间收进气泡内 —— */
.user-row {
  display: flex;
  justify-content: flex-end;
  width: 100%;
  max-width: var(--xq-col);
  margin-left: auto;
}

/* 用户列：气泡 + 失败重试按钮右对齐纵排，宽度上限收在此层 */
.user-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  width: fit-content;
  max-width: min(100%, 85%);
}

.user-bubble {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  width: fit-content;
  min-width: 64px;
  max-width: 100%;
  padding: 10px 14px;
  border-radius: var(--radius-xl) var(--radius-xl) var(--radius-sm) var(--radius-xl);
  background: var(--accent-soft);
  color: var(--color-text);
  transition: opacity 0.15s ease;
}

/* 发送失败：整泡弱化，重试按钮置于气泡外保持可点强度 */
.user-bubble.failed {
  opacity: 0.6;
}

.user-retry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.user-retry:hover {
  background: var(--accent-soft);
  color: var(--accent);
}

.user-retry svg {
  width: 12px !important;
  height: 12px !important;
}

.user-text {
  margin: 0;
  width: 100%;
  font-size: 15px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.user-time {
  font-size: 11px;
  line-height: 1;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

/* —— 助手区域：头像 + 内容列对齐 —— */
.agent-row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  max-width: calc(var(--xq-bubble-max) + 46px);
}

.agent-avatar img {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--color-card);
  box-shadow: var(--color-card-shadow);
}

.agent-content {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.agent-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 2px;
}

.agent-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.live-dot {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--accent);
  font-weight: 500;
}

.live-dot::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
  animation: pulse 1.4s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1);
  }
}

/* —— 中间步骤：弱化灰卡，流式时主色描边 —— */
.step-card {
  width: 100%;
  max-width: var(--xq-bubble-max);
  border-radius: var(--radius-lg);
  border: 1px solid transparent;
  background: var(--color-tag-bg);
  overflow: hidden;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.step-card.streaming {
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.step-card.done {
  opacity: 0.96;
}

.step-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
  text-align: left;
}

.step-icon {
  flex-shrink: 0;
  display: flex;
  color: var(--color-text-muted);
}

.step-label {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.step-badge {
  flex-shrink: 0;
  font-size: 10px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--color-text-muted);
  font-weight: 500;
}

.step-badge.live {
  background: var(--accent-soft);
  color: var(--accent);
}

.step-body {
  padding: 0 12px 12px;
  border-top: 1px solid var(--color-hr);
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-secondary);
  word-break: break-word;
}

.step-body :deep(.markdown-body) {
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-secondary);
}

.step-body :deep(.markdown-body a) {
  color: var(--accent);
}

.placeholder {
  color: var(--color-text-muted);
  font-size: 13px;
}

/* —— 主回复气泡：白卡 + 极淡描边 —— */
.assistant-bubble {
  position: relative;
  width: 100%;
  max-width: var(--xq-bubble-max);
  padding: 14px 16px;
  border-radius: var(--radius-sm) var(--radius-xl) var(--radius-xl) var(--radius-xl);
  background: var(--color-card);
  border: 1px solid var(--color-border);
  box-shadow: var(--color-card-shadow);
  color: var(--color-text);
  word-break: break-word;
}

.assistant-bubble.streaming {
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}

.assistant-bubble.error {
  border-color: color-mix(in srgb, var(--color-error) 30%, transparent);
  background: var(--color-error-soft);
}

.assistant-bubble.thinking {
  padding: 16px 18px;
  width: fit-content;
  min-width: 72px;
}

/* 正文排印：15px / 1.65，行内代码与链接走 token */
.assistant-bubble :deep(.markdown-body) {
  font-size: 15px;
  line-height: 1.65;
  color: var(--color-text);
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* 长 URL/代码/表格不撑破气泡，容器内横向滚动 */
.assistant-bubble :deep(.markdown-body pre),
.assistant-bubble :deep(.markdown-body table) {
  max-width: 100%;
  overflow-x: auto;
}

.assistant-bubble :deep(.markdown-body a) {
  color: var(--accent);
  font-weight: 500;
  overflow-wrap: anywhere;
  text-underline-offset: 2px;
}

.assistant-bubble :deep(.markdown-body a:hover) {
  text-decoration: underline;
}

/* 行内代码：标签灰底小胶囊，与 pre 内代码区分 */
.assistant-bubble :deep(.markdown-body code) {
  padding: 0.15em 0.4em;
  border-radius: var(--radius-sm);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 0.86em;
  font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
}

.assistant-bubble :deep(.markdown-body pre code) {
  padding: 0;
  background: transparent;
  font-size: inherit;
}

.assistant-bubble :deep(.markdown-body pre) {
  margin: 0.6em 0;
  font-size: 12px;
  border-radius: var(--radius-md);
}

/* 流式光标：跟随最后一段文本的呼吸竖线 */
.assistant-bubble.streaming :deep(.markdown-body > p:last-child)::after,
.assistant-bubble.streaming :deep(.markdown-body > li:last-child)::after {
  content: '';
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 3px;
  vertical-align: -0.15em;
  border-radius: 1px;
  background: var(--color-primary);
  animation: caret-blink 0.9s ease-in-out infinite;
}

@keyframes caret-blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.15;
  }
}

/* —— 气泡内页脚：时间居左，反馈按钮收进右下 —— */
.bubble-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.bubble-time {
  font-size: 11px;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.rate-row {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.rate-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  opacity: 0.6;
  transition:
    color 0.12s ease,
    background 0.12s ease,
    opacity 0.12s ease;
}

.rate-row:hover .rate-btn,
.rate-btn:focus-visible {
  opacity: 1;
}

.rate-btn:hover {
  background: var(--color-hover);
  color: var(--accent);
}

.rate-btn.on {
  color: var(--accent);
  background: var(--accent-soft);
  opacity: 1;
}

.rate-btn__flip {
  transform: rotate(180deg);
}

/* 中断收尾标注：跟随正文的小字灰注 */
.interrupt-note {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

/* 打字动画 */
.typing {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 12px;
}

.typing span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-primary);
  opacity: 0.35;
  animation: typing 1.2s ease-in-out infinite;
}

.typing span:nth-child(2) {
  animation-delay: 0.15s;
}
.typing span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes typing {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.timeline button {
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.timeline button svg {
  flex: none;
}

.step-icon svg {
  width: 14px !important;
  height: 14px !important;
}

.rate-btn svg {
  width: 14px !important;
  height: 14px !important;
}

.timeline :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

@media (max-width: 480px) {
  /* 窄屏：用户气泡放宽到 92%，长句不挤成细条 */
  .user-stack {
    max-width: 92%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .timeline *,
  .timeline *::before,
  .timeline *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
