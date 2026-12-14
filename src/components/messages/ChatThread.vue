<script setup lang="ts">
import type { ChatMessageItem, Contact } from '@/composables/useChat'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import UserAvatar from '@/components/UserAvatar.vue'
import {
  ANONYMOUS_DISPLAY_NAME,
  bubbleSenderLabel,
  canRecallMessage,
  contactDisplayAvatar,
  contactDisplayName,
  contactProfileBlocked,
  recalledBubbleText,
} from '@/utils/chatAnonymous'
import { defaultAvatarFor } from '@/utils/defaultAvatar'

defineOptions({ name: 'ChatThread' })

const props = defineProps<{
  contact: Contact
  history: ChatMessageItem[]
  currentUserId: number
  currentUserName: string
  currentUserAvatar: string
  anonymousMode: boolean
  draft: string
  mobile: boolean
  keyboardInset: number
}>()

const emit = defineEmits<{
  back: []
  'update:draft': [value: string]
  send: []
  recall: [messageId: number]
  'toggle-anonymous': []
}>()

const historyElement = useTemplateRef<HTMLDivElement>('historyElement')
const draftElement = useTemplateRef<HTMLTextAreaElement>('draftElement')

const conversationKey = computed(() => (
  props.contact.conversationKey || `${props.contact.userID}-${Boolean(props.contact.threadAnonymous)}`
))

const messageRows = computed(() => props.history.map((entry, index) => ({
  entry,
  key: entry.chatMsgID > 0 ? `message-${entry.chatMsgID}` : `pending-${index}-${entry.createdAt}`,
  time: timeSeparator(index),
})))

watch(conversationKey, () => {
  scrollToBottom()
})

watch(
  () => props.history.length,
  () => {
    scrollToBottom()
  },
)

watch(
  () => props.draft,
  async () => {
    await nextTick()
    resizeDraft()
  },
)

onMounted(() => {
  scrollToBottom()
  resizeDraft()
})

function scrollToBottom() {
  void nextTick(() => {
    const element = historyElement.value
    if (!element)
      return
    element.scrollTop = element.scrollHeight
  })
}

function resizeDraft() {
  const element = draftElement.value
  if (!element)
    return
  element.style.height = 'auto'
  element.style.height = `${Math.min(element.scrollHeight, 120)}px`
}

function updateDraft(value: string) {
  emit('update:draft', value)
}

function insertEmoji() {
  const element = draftElement.value
  const start = element?.selectionStart ?? props.draft.length
  const end = element?.selectionEnd ?? props.draft.length
  const nextValue = `${props.draft.slice(0, start)}😊${props.draft.slice(end)}`
  updateDraft(nextValue)
  void nextTick(() => {
    element?.focus()
    element?.setSelectionRange(start + 2, start + 2)
    resizeDraft()
  })
}

function messageShowsAnonymous(entry: ChatMessageItem) {
  return Boolean(entry.isAnonymous) && !entry.isRecalled
}

function senderLabel(entry: ChatMessageItem) {
  return bubbleSenderLabel(
    entry,
    props.currentUserId,
    props.currentUserName,
    contactDisplayName(props.contact),
  )
}

function avatarForMessage(entry: ChatMessageItem) {
  if (messageShowsAnonymous(entry)) {
    return {
      src: defaultAvatarFor(0),
      userId: 0,
      name: ANONYMOUS_DISPLAY_NAME,
    }
  }
  if (entry.senderUserID === props.currentUserId) {
    return {
      src: props.currentUserAvatar,
      userId: props.currentUserId,
      name: props.currentUserName,
    }
  }
  return {
    src: contactDisplayAvatar(props.contact),
    userId: contactProfileBlocked(props.contact) ? 0 : props.contact.userID,
    name: contactDisplayName(props.contact),
  }
}

function threadHeadSub() {
  if (props.contact.threadAnonymous && props.anonymousMode)
    return '匿名通道 · 对方将看不到你的身份'
  if (props.contact.threadAnonymous && props.contact.peerMasked)
    return '匿名通道 · 对方身份已隐藏'
  if (props.contact.threadAnonymous)
    return '匿名通道'
  return props.contact.intro || ''
}

function anonymousButtonLabel() {
  if (!props.contact.threadAnonymous)
    return '发起匿名会话'
  return props.anonymousMode ? '匿名发送已开启' : '匿名发送已关闭'
}

function sameDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate()
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function formatClock(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatFullDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${formatClock(date)}`
}

function timeSeparator(index: number) {
  const entry = props.history[index]
  if (!entry)
    return ''

  const date = new Date(entry.createdAt)
  if (Number.isNaN(date.getTime()))
    return ''

  if (index === 0)
    return formatFullDate(date)

  const previous = new Date(props.history[index - 1].createdAt)
  if (Number.isNaN(previous.getTime()))
    return formatFullDate(date)

  if (!sameDay(previous, date)) {
    if (previous.getFullYear() === date.getFullYear())
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${formatClock(date)}`
    return formatFullDate(date)
  }

  if (date.getTime() - previous.getTime() > 5 * 60 * 1000)
    return formatClock(date)

  return ''
}
</script>

<template>
  <section
    class="chat-thread"
    :style="{ '--chat-kb-inset': `${keyboardInset}px` }"
    aria-label="私信聊天"
  >
    <header class="thread-header">
      <button
        v-if="mobile"
        type="button"
        class="thread-header__back"
        aria-label="返回会话列表"
        @click="emit('back')"
      >
        <Icon icon="tabler:chevron-left" width="25" height="25" aria-hidden="true" />
      </button>

      <UserAvatar
        class="thread-header__avatar"
        :src="contactDisplayAvatar(contact)"
        :user-id="contactProfileBlocked(contact) ? 0 : contact.userID"
        :no-profile-link="contactProfileBlocked(contact)"
      />

      <div class="thread-header__text">
        <h2 class="thread-header__name">{{ contactDisplayName(contact) }}</h2>
        <p v-if="threadHeadSub()" class="thread-header__sub">{{ threadHeadSub() }}</p>
      </div>
    </header>

    <div ref="historyElement" class="lite-scrollbar thread-history" aria-live="polite">
      <div class="thread-history__inner">
        <template v-for="row in messageRows" :key="row.key">
          <div v-if="row.time" class="thread-time">{{ row.time }}</div>

          <div v-if="row.entry.isRecalled" class="thread-recalled">
            {{ recalledBubbleText(currentUserId, row.entry.senderUserID) }}
          </div>

          <div
            v-else
            class="thread-message"
            :class="{ 'thread-message--self': row.entry.senderUserID === currentUserId }"
          >
            <UserAvatar
              class="thread-message__avatar"
              :src="avatarForMessage(row.entry).src"
              :user-id="avatarForMessage(row.entry).userId"
              no-profile-link
            />

            <div class="thread-message__content">
              <div
                v-if="messageShowsAnonymous(row.entry) || canRecallMessage(row.entry, currentUserId)"
                class="thread-message__meta"
              >
                <span v-if="messageShowsAnonymous(row.entry)" class="thread-message__sender">
                  {{ senderLabel(row.entry) }} · 匿名
                </span>
                <button
                  v-if="canRecallMessage(row.entry, currentUserId)"
                  type="button"
                  class="thread-message__recall"
                  @click="emit('recall', row.entry.chatMsgID)"
                >
                  撤回
                </button>
              </div>
              <div
                class="thread-bubble"
                :class="[
                  row.entry.senderUserID === currentUserId ? 'thread-bubble--self' : 'thread-bubble--peer',
                  { 'thread-bubble--anonymous': messageShowsAnonymous(row.entry) },
                ]"
              >
                {{ row.entry.content }}
              </div>
            </div>
          </div>
        </template>

        <div v-if="!history.length" class="thread-history__empty">
          <span class="thread-history__empty-icon">
            <Icon icon="tabler:message-circle-2" width="30" height="30" aria-hidden="true" />
          </span>
          <p>还没有消息</p>
          <span>发条私信，和对方打个招呼吧</span>
        </div>
      </div>
    </div>

    <footer class="thread-composer">
      <button
        type="button"
        class="thread-composer__anonymous"
        :class="{ 'thread-composer__anonymous--active': contact.threadAnonymous && anonymousMode }"
        :title="anonymousButtonLabel()"
        @click="emit('toggle-anonymous')"
      >
        <Icon icon="tabler:mask" width="17" height="17" aria-hidden="true" />
        <span>{{ anonymousButtonLabel() }}</span>
      </button>

      <div class="thread-composer__bar">
        <textarea
          ref="draftElement"
          :value="draft"
          class="lite-scrollbar thread-composer__input"
          rows="1"
          maxlength="8000"
          placeholder="发消息…"
          @input="updateDraft(($event.target as HTMLTextAreaElement).value)"
          @keydown.ctrl.enter.prevent="emit('send')"
        />
        <button
          type="button"
          class="thread-composer__emoji"
          aria-label="插入表情"
          title="插入表情"
          @click="insertEmoji"
        >
          <Icon icon="tabler:mood-smile" width="21" height="21" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="thread-composer__send"
          :disabled="!draft.trim()"
          aria-label="发送消息"
          title="发送"
          @click="emit('send')"
        >
          <Icon icon="tabler:send-2" width="19" height="19" aria-hidden="true" />
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped lang="scss">
.chat-thread {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--color-card);
}

.thread-header {
  display: flex;
  min-height: 72px;
  flex-shrink: 0;
  align-items: center;
  gap: 12px;
  padding: 10px 22px;
  border-bottom: 1px solid var(--chat-border);
  background: var(--color-card);
}

.thread-header__back {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  margin-left: -8px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--chat-text);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
  }

  &:active {
    background: var(--color-active);
  }
}

.thread-header__avatar.user {
  --userImage: 40px;
  width: 40px;
  min-width: 40px;
}

.thread-header__text {
  min-width: 0;
  flex: 1;
}

.thread-header__name {
  margin: 0;
  overflow: hidden;
  color: var(--chat-text);
  font-size: 16px;
  font-weight: 650;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thread-header__sub {
  margin: 3px 0 0;
  overflow: hidden;
  color: var(--chat-text-secondary);
  font-size: 12px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thread-history {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 20px 24px 24px;
  background: var(--chat-bg-main);
}

.thread-history__inner {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
}

.thread-time {
  margin: 10px 0 18px;
  color: var(--chat-text-tips);
  font-size: 11px;
  line-height: 1.4;
  text-align: center;
}

.thread-message {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin-bottom: 16px;

  &--self {
    flex-direction: row-reverse;
  }
}

.thread-message__avatar.user {
  --userImage: 30px;
  width: 30px;
  min-width: 30px;
  flex: 0 0 30px;
}

.thread-message__content {
  display: flex;
  min-width: 0;
  max-width: min(74%, 520px);
  flex-direction: column;
  align-items: flex-start;
}

.thread-message--self .thread-message__content {
  align-items: flex-end;
}

.thread-message__meta {
  display: flex;
  min-height: 17px;
  align-items: center;
  gap: 8px;
  margin: 0 4px 4px;
  color: var(--chat-text-tips);
  font-size: 11px;
  line-height: 1.3;
}

.thread-message--self .thread-message__meta {
  justify-content: flex-end;
}

.thread-message__sender {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thread-message__recall {
  flex-shrink: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--chat-text-tips);
  font: inherit;
  cursor: pointer;

  &:hover {
    color: var(--accent);
    text-decoration: underline;
  }
}

.thread-bubble {
  padding: 10px 14px;
  border: 1px solid transparent;
  font-size: 15px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.thread-bubble--peer {
  border-color: var(--chat-bubble-border-peer);
  border-radius: 4px 16px 16px 16px;
  background: var(--chat-bubble-peer);
  color: var(--chat-text);
}

.thread-bubble--self {
  border-radius: 16px 4px 16px 16px;
  background: var(--color-primary);
  color: var(--color-button);
}

.thread-bubble--anonymous {
  border-style: dashed;
}

.thread-bubble--self.thread-bubble--anonymous {
  border-color: color-mix(in srgb, var(--color-button) 58%, transparent);
}

.thread-recalled {
  width: fit-content;
  max-width: 90%;
  margin: 8px auto 18px;
  padding: 4px 12px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-tips);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}

.thread-history__empty {
  display: flex;
  min-height: 280px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  color: var(--chat-text-tips);
  text-align: center;
}

.thread-history__empty-icon {
  display: grid;
  width: 58px;
  height: 58px;
  margin-bottom: 13px;
  place-items: center;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-secondary);
}

.thread-history__empty p {
  margin: 0 0 5px;
  color: var(--chat-text-secondary);
  font-size: 14px;
  font-weight: 600;
}

.thread-history__empty > span:last-child {
  font-size: 12px;
}

.thread-composer {
  flex-shrink: 0;
  padding: 10px 22px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--chat-border);
  background: var(--color-card);
}

.thread-composer__anonymous {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  gap: 5px;
  margin: 0 0 7px 2px;
  padding: 3px 9px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--chat-text-tips);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
    color: var(--chat-text-secondary);
  }

  &--active,
  &--active:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.thread-composer__bar {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 4px 6px 4px 14px;
  border: 1px solid var(--chat-border-strong);
  border-radius: var(--radius-full);
  background: var(--chat-bg-main);
  transition: border-color 150ms ease, box-shadow 150ms ease, background 150ms ease;

  &:focus-within {
    border-color: var(--accent);
    background: var(--color-card);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
}

.thread-composer__input {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  max-height: 120px;
  flex: 1;
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--chat-text);
  font: inherit;
  font-size: 15px;
  line-height: 1.45;
  padding: 8px 2px;

  &::placeholder {
    color: var(--chat-text-tips);
  }
}

.thread-composer__emoji,
.thread-composer__send {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  padding: 0;
  border-radius: var(--radius-full);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.thread-composer__emoji {
  border: 0;
  background: transparent;
  color: var(--chat-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--chat-text);
  }
}

.thread-composer__send {
  border: 0;
  background: var(--color-primary);
  color: var(--color-button);
  transition: background 150ms ease, opacity 150ms ease, transform 120ms ease;

  &:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  &:not(:disabled):active {
    transform: scale(0.96);
  }
}

.lite-scrollbar {
  scrollbar-color: var(--chat-border-strong) transparent;
  scrollbar-width: thin;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: var(--radius-full);
    background: var(--chat-border-strong);
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

@media screen and (max-width: 768px) {
  .chat-thread {
    height: 100vh;
    height: 100dvh;
    padding-bottom: var(--chat-kb-inset, 0px);
  }

  .thread-header {
    min-height: calc(60px + env(safe-area-inset-top, 0px));
    gap: 9px;
    padding: calc(8px + env(safe-area-inset-top, 0px)) 12px 8px;
  }

  .thread-header__back {
    margin-left: -5px;
  }

  .thread-header__avatar.user {
    --userImage: 34px;
    width: 34px;
    min-width: 34px;
  }

  .thread-header__name {
    font-size: 16px;
  }

  .thread-header__sub {
    font-size: 11px;
  }

  .thread-history {
    padding: 16px 13px 20px;
  }

  .thread-time {
    margin: 6px 0 15px;
  }

  .thread-message {
    gap: 8px;
    margin-bottom: 14px;
  }

  .thread-message__avatar.user {
    --userImage: 28px;
    width: 28px;
    min-width: 28px;
    flex-basis: 28px;
  }

  .thread-message__content {
    max-width: min(76%, 460px);
  }

  .thread-bubble {
    padding: 9px 12px;
    font-size: 15px;
  }

  .thread-composer {
    padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  }

  .thread-composer__anonymous {
    min-height: 32px;
    margin-bottom: 5px;
  }

  .thread-composer__bar {
    padding-left: 12px;
  }

  .thread-composer__input {
    min-height: 38px;
    font-size: 16px;
  }

  .thread-composer__emoji,
  .thread-composer__send {
    width: 38px;
    height: 38px;
    flex-basis: 38px;
  }
}
</style>
