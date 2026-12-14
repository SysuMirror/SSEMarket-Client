<script setup lang="ts">
import type { ConversationSummary } from '@/api/opsagent/conversation'
import { Icon } from '@iconify/vue'
import { ref } from 'vue'

const props = defineProps<{
  conversations: ConversationSummary[]
  activeId: string
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'select', sessionId: string): void
  (e: 'create'): void
  (e: 'rename', sessionId: string, title: string): void
  (e: 'remove', sessionId: string): void
  (e: 'close'): void
}>()

const editingId = ref('')
const editingTitle = ref('')
const confirmingId = ref('')
let confirmTimer: ReturnType<typeof setTimeout> | null = null

function focusRename(el: unknown) {
  if (el)
    (el as HTMLInputElement).focus()
}

function startRename(conv: ConversationSummary) {
  editingId.value = conv.session_id
  editingTitle.value = conv.title || ''
}

function commitRename() {
  const title = editingTitle.value.trim()
  if (title && editingId.value)
    emit('rename', editingId.value, title)
  editingId.value = ''
}

function cancelRename() {
  editingId.value = ''
}

function askRemove(sessionId: string) {
  if (confirmingId.value === sessionId) {
    confirmingId.value = ''
    if (confirmTimer)
      clearTimeout(confirmTimer)
    emit('remove', sessionId)
    return
  }
  confirmingId.value = sessionId
  if (confirmTimer)
    clearTimeout(confirmTimer)
  confirmTimer = setTimeout(() => {
    confirmingId.value = ''
  }, 2600)
}

function timeLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()))
    return ''
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay)
    return d.toLocaleTimeString().slice(0, 5)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function onItemKeydown(e: KeyboardEvent, sessionId: string) {
  if (e.isComposing)
    return
  // 回车或空格激活（role=button 的键盘等价物）
  if (e.key === 'Enter' || e.key === ' ') {
    if (editingId.value === sessionId)
      return
    e.preventDefault()
    emit('select', sessionId)
  }
}
</script>

<template>
  <aside class="conv-sidebar">
    <button type="button" class="new-chat-btn" :disabled="props.loading" @click="emit('create')">
      <Icon
        :icon="props.loading ? 'tabler:loader-2' : 'tabler:plus'"
        width="15"
        height="15"
        class="new-chat-btn__icon"
        :class="{ 'new-chat-btn__icon--spin': props.loading }"
        aria-hidden="true"
      />
      开启新对话
    </button>

    <nav class="conv-list lite-scrollbar" aria-label="历史对话">
      <p class="list-title">
        历史对话
      </p>
      <!-- 首次加载且列表为空：骨架占位，避免空态文案顶替加载态 -->
      <div v-if="props.conversations.length === 0 && props.loading" class="list-skeleton" aria-hidden="true">
        <span class="skeleton-bar" />
        <span class="skeleton-bar skeleton-bar--2" />
        <span class="skeleton-bar skeleton-bar--3" />
      </div>
      <p v-else-if="props.conversations.length === 0" class="list-empty">
        还没有历史对话，发第一条消息开始吧
      </p>
      <div
        v-for="conv in props.conversations"
        :key="conv.session_id"
        class="conv-item"
        :class="{ active: conv.session_id === props.activeId }"
        role="button"
        tabindex="0"
        :aria-current="conv.session_id === props.activeId ? 'true' : undefined"
        @click="editingId !== conv.session_id && emit('select', conv.session_id)"
        @keydown="onItemKeydown($event, conv.session_id)"
      >
        <template v-if="editingId === conv.session_id">
          <input
            :ref="focusRename"
            v-model="editingTitle"
            class="rename-input"
            name="conversation-title"
            placeholder="输入会话名称…"
            maxlength="60"
            autocomplete="off"
            aria-label="会话名称"
            @click.stop
            @keydown.enter.prevent="commitRename"
            @keydown.esc.stop.prevent="cancelRename"
            @blur="commitRename"
          >
        </template>
        <template v-else>
          <span class="conv-title">{{ conv.title || '未命名对话' }}</span>
          <span class="conv-actions" @click.stop @keydown.stop>
            <button type="button" class="conv-btn" aria-label="重命名会话" title="重命名" @click="startRename(conv)">
              <Icon icon="tabler:pencil" width="13" height="13" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="conv-btn danger"
              :class="{ confirming: confirmingId === conv.session_id }"
              :aria-label="confirmingId === conv.session_id ? '再次点击确认删除' : '删除会话'"
              :title="confirmingId === conv.session_id ? '再次点击确认删除' : '删除'"
              @click="askRemove(conv.session_id)"
            >
              <Icon v-if="confirmingId !== conv.session_id" icon="tabler:trash" width="13" height="13" aria-hidden="true" />
              <span v-else class="confirm-text" aria-hidden="true">确认</span>
            </button>
          </span>
          <time class="conv-time">{{ timeLabel(conv.updated_at) }}</time>
        </template>
      </div>
    </nav>

    <button type="button" class="mobile-close" @click="emit('close')">
      收起
    </button>
  </aside>
</template>

<style scoped>
/* 会话侧栏：与全站 PcSidebar 同语言 —— 胶囊行 + 激活 --accent-soft 底 */
.conv-sidebar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  height: 100%;
  padding: 14px 12px;
  background: var(--color-card);
  border-right: 1px solid var(--color-border);
}

.conv-sidebar button {
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.conv-sidebar button svg {
  flex: none;
}

.new-chat-btn svg {
  width: 15px !important;
  height: 15px !important;
}

.conv-btn svg {
  width: 13px !important;
  height: 13px !important;
}

.conv-sidebar :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

/* 主操作：主色主按钮（对齐侧栏"发布"钮的胶囊语言） */
.new-chat-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  flex-shrink: 0;
  width: 100%;
  padding: 11px 14px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--color-primary);
  color: var(--color-button);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s ease,
    transform 0.1s ease;
}

.new-chat-btn:hover:not(:disabled) {
  background: var(--accent-hover);
}

.new-chat-btn:active:not(:disabled) {
  transform: scale(0.98);
}

.new-chat-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.list-title {
  margin: 4px 8px 0;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--color-text-muted);
}

.list-empty {
  margin: 8px 8px;
  font-size: 12.5px;
  color: var(--color-text-muted);
}

/* 加载骨架：浅灰圆角占位条，高度与会话行接近，加载完成无缝替换 */
.list-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 8px 2px;
}

.skeleton-bar {
  display: block;
  height: 38px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  animation: conv-skeleton 1.4s ease-in-out infinite;
}

.skeleton-bar--2 {
  width: 84%;
}

.skeleton-bar--3 {
  width: 68%;
}

@keyframes conv-skeleton {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.5;
  }
}

.conv-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 胶囊列表行（对齐全站侧栏导航语言：胶囊行 + hover 浅灰底） */
.conv-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-full);
  color: var(--color-text);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.conv-item:hover {
  background: var(--color-hover);
}

.conv-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

/* 激活态：中性胶囊底 + 加重标题（与侧栏导航激活语言一致，克制用色） */
.conv-item.active,
.conv-item.active:hover {
  background: var(--color-tag-bg);
}

.conv-item.active .conv-title {
  color: var(--color-text);
  font-weight: 600;
}

.conv-item.active .conv-time {
  color: var(--color-text-secondary);
}

.conv-title {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.conv-time {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

/* 悬停浮出的行内操作 */
.conv-actions {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: none;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: var(--radius-full);
  background: var(--color-card);
  box-shadow: var(--color-card-hover-shadow);
}

.conv-item:hover .conv-actions,
.conv-item:focus-within .conv-actions {
  display: inline-flex;
}

.conv-item:hover .conv-time,
.conv-item:focus-within .conv-time {
  visibility: hidden;
}

.conv-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.conv-btn:hover {
  background: var(--color-hover);
  color: var(--accent);
}

/* 删除：警示红 */
.conv-btn.danger:hover {
  color: var(--color-error);
  background: var(--color-error-soft);
}

.conv-btn.danger.confirming {
  width: auto;
  padding: 0 8px;
  font-size: 11px;
  color: var(--color-error);
  background: var(--color-error-soft);
}

.confirm-text {
  font-weight: 600;
  white-space: nowrap;
}

/* 重命名输入：标签底无边框，聚焦主色描边 */
.rename-input {
  flex: 1;
  min-width: 0;
  padding: 5px 10px;
  border: none;
  border-radius: var(--radius-md);
  outline: none;
  background: var(--color-tag-bg);
  color: var(--color-text);
  font: inherit;
  font-size: 13px;
  transition:
    box-shadow 0.15s ease,
    background 0.15s ease;
}

.rename-input:focus {
  background: var(--color-card);
  box-shadow: 0 0 0 1.5px var(--accent);
}

.rename-input::placeholder {
  color: var(--color-text-muted);
}

.mobile-close {
  display: none;
}

.lite-scrollbar::-webkit-scrollbar {
  width: 4px;
}

.lite-scrollbar::-webkit-scrollbar-thumb {
  background: var(--color-scroll-thumb);
  border-radius: var(--radius-full);
}

@media (max-width: 768px) {
  .mobile-close {
    display: block;
    flex-shrink: 0;
    width: 100%;
    padding: 8px;
    border: none;
    border-radius: var(--radius-full);
    background: var(--color-tag-bg);
    color: var(--color-text-secondary);
    font-size: 12.5px;
    cursor: pointer;
  }
}

@media (prefers-reduced-motion: reduce) {
  .conv-sidebar *,
  .conv-sidebar *::before,
  .conv-sidebar *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}

/* 加载态：仅按钮图标旋转，列表区零布局变化（避免侧栏抖动） */
.new-chat-btn__icon--spin {
  animation: conv-spin 0.8s linear infinite;
}

@keyframes conv-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
