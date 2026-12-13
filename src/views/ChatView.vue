<script setup lang="ts">
import type { ChatMessageItem, RelevantUser } from '@/composables/useChat'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getInfoById } from '@/api/info/getInfo'
import { showMsg } from '@/components/MessageBox'
import UserAvatar from '@/components/UserAvatar.vue'
import { useChat } from '@/composables/useChat'
import { useUserStore } from '@/store/userStore'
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

export interface MessageCreation {
  senderUserID: number
  targetUserID: number
  content: string
}

export interface Message extends MessageCreation {
  chatMsgID: number
  createdAt: string
}

const { embedded = false } = defineProps<{
  /** 嵌入消息中心时隐藏侧栏标题并铺满父容器 */
  embedded?: boolean
}>()

const route = useRoute()
const { userInfo } = useUserStore()
const { on, off, contacts, chatHistory, sendChatMessage, recallMessage, selectContact: selectChatContact, addContact, current, isAnonymousMode, setAnonymousMode, leaveCurrentView } = useChat()

const draft = ref('')
type Contact = RelevantUser & Partial<{ ban: string, phone: string, punishnum: number, intro: string, unRead: number, emailpush: boolean }>

const historyDiv = useTemplateRef<HTMLDivElement>('historyDiv')
const isMobile = ref(false)
const keyboardInset = ref(0)
const mobilePane = ref<'list' | 'thread'>('list')

function updateIsMobile() {
  isMobile.value = window.innerWidth <= 768
}

function syncKeyboardInset() {
  if (!isMobile.value || mobilePane.value !== 'thread') {
    keyboardInset.value = 0
    return
  }
  const vv = window.visualViewport
  if (!vv) {
    keyboardInset.value = 0
    return
  }
  keyboardInset.value = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
}

function onVisualViewportChange() {
  syncKeyboardInset()
  scrollHistory()
}

const showContactAside = computed(() => !isMobile.value || mobilePane.value === 'list')
const showChatSection = computed(() => !isMobile.value || mobilePane.value === 'thread')

watch(isMobile, (m) => {
  if (!m) {
    mobilePane.value = 'list'
    return
  }
  if (current.userID)
    mobilePane.value = 'thread'
})

watch(
  () => current.userID,
  (id) => {
    if (isMobile.value && id)
      mobilePane.value = 'thread'
  },
)

function onNewMessage(data: ChatMessageItem) {
  if (data.senderUserID === current.userID) {
    const el = historyDiv.value
    if (!el)
      return
    scrollHistory()
  }
}

function onMessageAck(data: { code: number, msg: string }) {
  if (data.code === 0) {
    toastError(`请求失败：${data.msg} (${data.code})`)
    console.error(data)
  }
}

function toastError(content: string) {
  console.error(content)
  showMsg(`内部错误：${content}`)
}

function handleDraftKeyDown(event: KeyboardEvent) {
  if (event.key === 'Enter' && event.ctrlKey) {
    sendMessage()
    event.stopPropagation()
  }
}

function backToContacts() {
  mobilePane.value = 'list'
}

function openContact(sel: Contact) {
  selectContact(sel)
}

function selectContact(sel: Contact) {
  draft.value = ''

  selectChatContact(sel).then(() => {
    scrollHistory()
    if (isMobile.value)
      mobilePane.value = 'thread'
  }).catch((error) => {
    toastError(`联系人切换失败：${error.message}`)
    console.error(error)
  })
}

function scrollHistory() {
  nextTick(() => {
    const el = historyDiv.value
    if (!el)
      return
    historyDiv.value.scrollTop = historyDiv.value.scrollHeight
  })
}

function insertEmoji() {
  draft.value += '😊'
}

function sendMessage() {
  if (draft.value === '') {
    return
  }

  if (!sendChatMessage(draft.value)) {
    toastError('消息发送失败（服务器未连接）')
  }

  draft.value = ''
  scrollHistory()
}

function toggleAnonymousMode() {
  if (current.threadAnonymous) {
    setAnonymousMode(!isAnonymousMode.value)
    return
  }
  startAnonymousThread()
}

function startAnonymousThread() {
  if (!current.userID)
    return
  const existing = contacts.find(c => c.userID === current.userID && c.threadAnonymous)
  if (existing) {
    selectContact(existing)
    return
  }
  addContact({ ...current }, { threadAnonymous: true })
  const created = contacts.find(c => c.userID === current.userID && c.threadAnonymous)
  if (created)
    selectContact(created)
}

function messageShowsAnonymous(entry: ChatMessageItem) {
  return Boolean(entry.isAnonymous) && !entry.isRecalled
}

async function handleRecall(entry: ChatMessageItem) {
  if (!canRecallMessage(entry, userInfo.userID))
    return
  const ok = await recallMessage(entry.chatMsgID)
  if (!ok)
    showMsg('撤回失败，请稍后重试')
}

function senderLabel(entry: ChatMessageItem) {
  return bubbleSenderLabel(
    entry,
    userInfo.userID,
    userInfo.name,
    contactDisplayName(current),
  )
}

function avatarForMessage(entry: ChatMessageItem) {
  if (messageShowsAnonymous(entry)) {
    return { src: defaultAvatarFor(0), userId: 0, alt: ANONYMOUS_DISPLAY_NAME }
  }
  if (entry.senderUserID === userInfo.userID) {
    return { src: userInfo.avatarURL, userId: userInfo.userID, alt: userInfo.name }
  }
  return {
    src: contactDisplayAvatar(current),
    userId: contactProfileBlocked(current) ? 0 : current.userID,
    alt: contactDisplayName(current),
  }
}

function threadHeadSub() {
  if (current.threadAnonymous && isAnonymousMode.value)
    return '匿名通道 · 你的消息将隐藏身份'
  if (current.threadAnonymous && current.peerMasked)
    return '匿名通道 · 对方身份已隐藏'
  if (current.threadAnonymous)
    return '匿名通道'
  return current.intro || ''
}

function contactTime(value?: string) {
  if (!value)
    return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
    return ''
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  if (sameDay)
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date.getMonth() + 1}-${date.getDate()}`
}

function getTimeShow(idx: number) {
  if (idx === 0) {
    const date = new Date(chatHistory[0].createdAt)
    const str = date.toLocaleString()
    return str.substring(0, str.length - 3)
  }

  const prev = new Date(chatHistory[idx - 1].createdAt)
  const date = new Date(chatHistory[idx].createdAt)
  if (!checkSameDay(prev, date)) {
    if (prev.getFullYear() === date.getFullYear()) {
      const str = date.toLocaleString()
      return str.substring(5, str.length - 3)
    }
    const str = date.toLocaleString()
    return str.substring(0, str.length - 3)
  }
  if (date.getTime() - prev.getTime() > 300000) {
    const str = date.toLocaleTimeString()
    return str.substring(0, str.length - 3)
  }
  return null
}

function checkSameDay(x: Date, y: Date) {
  return (
    x.getFullYear() === y.getFullYear()
    && x.getMonth() === y.getMonth()
    && x.getDate() === y.getDate()
  )
}

onMounted(() => {
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
  window.visualViewport?.addEventListener('resize', onVisualViewportChange)
  window.visualViewport?.addEventListener('scroll', onVisualViewportChange)
  syncKeyboardInset()

  on('NewMessage', onNewMessage)
  on('MessageAck', onMessageAck)
  const reqId = route.query.user
  const openAnonymous = route.query.anonymous === '1'
  if (!reqId) {
    if (current.userID) {
      selectContact(current)
    }
    return
  }
  if (Number(reqId) === userInfo.userID) {
    toastError('不能给自己发消息哦！')
  }
  getInfoById(Number(reqId))
    .then((res) => {
      const contact = {
        ...res,
        unRead: 0,
        identity: '',
      }
      addContact(contact, { threadAnonymous: openAnonymous })
      const toOpen = contacts.find(c => c.userID === contact.userID && Boolean(c.threadAnonymous) === openAnonymous)
      if (toOpen)
        selectContact(toOpen)
    })
    .catch((error) => {
      if (error.response) {
        const res = error.response
        toastError(`请求无效：${res.msg} (${res.code})`)
        console.error(res)
      }
    })
})

onUnmounted(() => {
  window.removeEventListener('resize', updateIsMobile)
  window.visualViewport?.removeEventListener('resize', onVisualViewportChange)
  window.visualViewport?.removeEventListener('scroll', onVisualViewportChange)
  off('NewMessage', onNewMessage)
  off('MessageAck', onMessageAck)
  void leaveCurrentView()
})

watch([isMobile, mobilePane], () => {
  syncKeyboardInset()
})
</script>

<template>
  <div
    class="chat-page"
    :class="{
      'chat-page--embedded': embedded,
      'chat-page--mobile-list': isMobile && mobilePane === 'list',
      'chat-page--mobile-thread': isMobile && mobilePane === 'thread',
    }"
    :style="{ '--chat-kb-inset': `${keyboardInset}px` }"
  >
    <aside v-show="showContactAside" class="contact-aside">
      <div v-if="!embedded" class="contact-aside__head">
        <Icon icon="tabler:message-circle" class="contact-aside__head-icon" width="20" height="20" aria-hidden="true" />
        <span class="contact-aside__title">私信</span>
      </div>
      <!-- 嵌入消息中心：列表栏顶部居中标题行（移动端由样式隐藏，保留原头条 Tab） -->
      <div v-else class="contact-aside__head contact-aside__head--center">
        <span class="contact-aside__title">消息</span>
      </div>
      <div class="lite-scrollbar contact-aside__scroll">
        <div
          v-for="entry in contacts"
          :key="entry.conversationKey || entry.userID"
          class="contact-row"
          :class="{
            'contact-row--active': current.conversationKey === entry.conversationKey || (current.userID === entry.userID && Boolean(current.threadAnonymous) === Boolean(entry.threadAnonymous)),
            'contact-row--masked': entry.peerMasked,
          }"
          role="button"
          tabindex="0"
          @click="openContact(entry)"
          @keydown.enter.prevent="openContact(entry)"
        >
          <div class="contact-row__avatar-wrap" :class="{ 'contact-row__avatar-wrap--anon': entry.peerMasked }">
            <UserAvatar
              class="contact-row__avatar"
              :src="contactDisplayAvatar(entry)"
              :user-id="contactProfileBlocked(entry) ? 0 : entry.userID"
              :alt="contactDisplayName(entry)"
              :no-profile-link="contactProfileBlocked(entry)"
            />
          </div>
          <div class="contact-row__meta">
            <div class="contact-row__top">
              <span class="contact-row__name">{{ contactDisplayName(entry) }}</span>
              <time v-if="entry.lastMessageAt" class="contact-row__time">{{ new Date(entry.lastMessageAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) }}</time>
            </div>
            <div class="contact-row__preview">
              {{ entry.lastMessagePreview || entry.intro }}
            </div>
          </div>
          <div class="contact-row__side">
            <span class="contact-row__time">{{ contactTime(entry.lastMessageAt) }}</span>
            <span v-if="entry.unRead" class="contact-row__badge">{{ entry.unRead > 99 ? '99+' : entry.unRead }}</span>
          </div>
        </div>
        <div v-if="!contacts.length" class="contact-empty">
          暂无会话
        </div>
      </div>
    </aside>

    <section v-show="showChatSection" class="chat-thread">
      <template v-if="current.userID">
        <header class="thread-head">
          <button
            v-if="isMobile"
            type="button"
            class="thread-head__back"
            aria-label="返回会话列表"
            @click="backToContacts"
          >
            <Icon icon="tabler:chevron-left" width="24" height="24" />
          </button>
          <UserAvatar
            class="thread-head__avatar"
            :src="contactDisplayAvatar(current)"
            :user-id="contactProfileBlocked(current) ? 0 : current.userID"
            :alt="contactDisplayName(current)"
            :no-profile-link="contactProfileBlocked(current)"
          />
          <div class="thread-head__text">
            <div class="thread-head__name">
              {{ contactDisplayName(current) }}
            </div>
            <div v-if="threadHeadSub()" class="thread-head__sub">
              {{ threadHeadSub() }}
            </div>
          </div>
        </header>

        <div ref="historyDiv" class="lite-scrollbar thread-body">
          <div v-for="(entry, i) in chatHistory" :key="entry.chatMsgID || `pending-${i}-${entry.createdAt}`" class="thread-msg-group">
            <div v-if="getTimeShow(i)" class="thread-time">
              {{ getTimeShow(i) }}
            </div>
            <div v-if="entry.isRecalled" class="thread-recalled">
              {{ recalledBubbleText(userInfo.userID, entry.senderUserID) }}
            </div>
            <div
              v-else
              class="thread-bubble-row"
              :class="{ 'thread-bubble-row--self': entry.senderUserID === userInfo.userID }"
            >
              <UserAvatar
                class="thread-bubble-row__avatar"
                :src="avatarForMessage(entry).src"
                :user-id="avatarForMessage(entry).userId"
                :alt="avatarForMessage(entry).alt"
                no-profile-link
              />
              <div class="thread-bubble-stack">
                <div class="thread-bubble-sender">
                  {{ senderLabel(entry) }}
                  <span v-if="messageShowsAnonymous(entry)" class="thread-anon" aria-hidden="true">· 匿名</span>
                  <button
                    v-if="canRecallMessage(entry, userInfo.userID)"
                    type="button"
                    class="thread-recall-btn"
                    @click="handleRecall(entry)"
                  >
                    撤回
                  </button>
                </div>
                <div
                  class="thread-bubble"
                  :class="[
                    entry.senderUserID === userInfo.userID ? 'thread-bubble--self' : 'thread-bubble--peer',
                    { 'thread-bubble--anon': messageShowsAnonymous(entry) },
                  ]"
                >
                  {{ entry.content }}
                </div>
              </div>
            </div>
          </div>
          <div v-if="!chatHistory.length" class="thread-empty">
            还没有消息，发条私信打个招呼吧
          </div>
        </div>

        <footer class="thread-composer">
          <button
            type="button"
            class="thread-composer__hint"
            :class="{ 'thread-composer__hint--active': current.threadAnonymous && isAnonymousMode }"
            :title="current.threadAnonymous ? (isAnonymousMode ? '关闭本条匿名发送' : '开启本条匿名发送') : '与此人发起匿名会话'"
            @click="toggleAnonymousMode"
          >
            <Icon icon="tabler:mask" width="18" height="18" />
            <span v-if="current.threadAnonymous">{{ isAnonymousMode ? '匿名发送已开启' : '匿名发送已关闭' }}</span>
            <span v-else>发起匿名会话</span>
          </button>
          <div class="thread-composer__bar">
            <textarea
              v-model="draft"
              class="lite-scrollbar thread-composer__input"
              placeholder="发消息…"
              rows="1"
              maxlength="8000"
              @keydown="handleDraftKeyDown"
            />
            <button
              type="button"
              class="thread-composer__emoji"
              aria-label="插入表情"
              @click="insertEmoji"
            >
              <Icon icon="tabler:mood-smile" width="20" height="20" />
            </button>
            <button
              type="button"
              class="thread-composer__send"
              :disabled="!draft.trim()"
              aria-label="发送"
              @click="sendMessage"
            >
              <Icon icon="tabler:send-2" width="20" height="20" />
            </button>
          </div>
        </footer>
      </template>
      <div v-else class="thread-placeholder">
        <Icon icon="tabler:message" width="72" height="72" class="thread-placeholder__icon" aria-hidden="true" />
        <p class="thread-placeholder__title">
          点击会话开启聊天
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
/* ===== 聊天页骨架：满高双栏，移动端单 pane 切换 ===== */
.chat-page {
  display: flex;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  gap: 0.75rem;
  padding: 0 12px 1rem;
  align-items: stretch;
  box-sizing: border-box;
  flex: 1 1 0;
  min-height: 0;
  height: 100%;

  &--embedded {
    max-width: none;
    margin: 0;
    padding: 0;
    gap: 0;
  }
}

@media screen and (min-width: 769px) {
  .chat-page {
    flex-direction: row;
    gap: 1rem;
    padding: 0 16px 1.25rem;
  }

  /* 嵌入消息中心：通栏无缝，去外边距与间隙 */
  .chat-page--embedded {
    padding: 0;
    gap: 0;
  }
}

.chat-page--mobile-list .chat-thread,
.chat-page--mobile-thread .contact-aside {
  display: none;
}

/* ===== 会话列表（左栏） ===== */
.contact-aside {
  display: flex;
  flex-direction: column;
  background: var(--chat-bg-elevated);
  border: 1px solid var(--chat-border);
  border-radius: var(--radius-xl);
  overflow: hidden;
  min-height: 0;
  box-shadow: var(--color-card-shadow);
}

@media screen and (min-width: 769px) {
  .contact-aside {
    width: min(300px, 32%);
    flex-shrink: 0;
    max-height: calc(90dvh - 100px);
  }

  /* 嵌入消息中心：列表栏定宽、右侧 1px 分割、去卡片化，与消息中心白底无缝拼接
     （--msg-list-w 由消息中心下发，保证与顶部头条左区严格对齐） */
  .chat-page--embedded .contact-aside {
    width: var(--msg-list-w, 400px);
    max-height: none;
    background: var(--color-card);
    border: none;
    border-right: 1px solid var(--chat-border);
    border-radius: 0;
    box-shadow: none;
  }

  /* 嵌入时跟随消息中心容器高度，避免被 90dvh 截短与左栏错位；会话主区同为通栏白底 */
  .chat-page--embedded .chat-thread {
    max-height: none;
    background: var(--color-card);
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  /* 嵌入时列表行满宽铺排，贴合列表版式 */
  .chat-page--embedded .contact-aside__scroll {
    padding: 6px 8px;
  }

  .chat-page--embedded .contact-row {
    border-radius: var(--radius-md);
    padding: 10px 12px;
  }
}

@media screen and (max-width: 768px) {
  .chat-page,
  .chat-page--embedded {
    padding: 0;
    gap: 0;
    max-width: none;
  }

  /* 移动端嵌入模式：消息中心头条已有 Tab，列表栏不再重复标题行。
     双类名提权（0,2,0）：基础规则 .contact-aside__head 的 display:flex 写在后面，
     单类名会被同特异性后向覆盖，导致这行重复标题在移动端一直可见 */
  .contact-aside__head.contact-aside__head--center {
    display: none;
  }

  .chat-page--mobile-list .contact-aside {
    width: 100%;
    flex: 1 1 0;
    max-height: none;
    height: 100%;
    border: none;
    border-radius: 0;
  }

  .chat-page--mobile-thread .chat-thread {
    display: flex;
    flex: 1 1 0;
    width: 100%;
    max-height: none;
    height: 100%;
    border: none;
    border-radius: 0;
  }

  .chat-page--mobile-thread .thread-composer {
    padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px) + var(--chat-kb-inset, 0px));
  }

  .chat-page--mobile-thread .thread-body {
    padding-bottom: calc(12px + var(--chat-kb-inset, 0px));
  }
}

.contact-aside__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 16px;
  font-weight: 600;
  font-size: 16px;
  color: var(--chat-text);
  border-bottom: 1px solid var(--chat-border);
  flex-shrink: 0;
}

.contact-aside__head-icon {
  color: var(--chat-accent);
  flex-shrink: 0;
}

.contact-aside__title {
  flex: 1;
}

/* 嵌入模式：列表栏顶部居中标题行（参考站形态，56px + 底部分割） */
.contact-aside__head--center {
  justify-content: center;
  height: 56px;
  padding: 0 16px;
  box-sizing: border-box;
}

.contact-aside__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 6px;
}

/* 会话行：头像 + 昵称/时间 + 最后一条预览 + 未读红点 */
.contact-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  cursor: pointer;
  border-radius: var(--radius-lg);
  transition: background 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
  }

  &:active {
    background: var(--color-active);
  }
}

/* 激活会话：整行浅灰底（不用主色，保持克制） */
.contact-row--active {
  background: var(--color-hover);

  &:hover {
    background: var(--color-hover);
  }
}

.contact-row__avatar-wrap {
  position: relative;
  flex-shrink: 0;
}

.contact-row__avatar.user {
  --userImage: 48px;
  width: 48px;
  min-width: 48px;
}

.contact-row__badge {
  position: absolute;
  top: -3px;
  right: -5px;
  min-width: 18px;
  padding: 0 5px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: var(--color-unread-text);
  background: var(--color-unread-bg);
  border-radius: var(--radius-full);
  box-shadow: 0 0 0 2px var(--chat-bg-elevated);
}

.contact-row--masked .contact-row__name {
  color: var(--chat-text-secondary);
}

.contact-row__avatar-wrap--anon .contact-row__avatar {
  opacity: 0.88;
}

.contact-row__meta {
  min-width: 0;
  flex: 1;
}

.contact-row__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.contact-row__name {
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--chat-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contact-row__time {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--chat-text-tips);
  white-space: nowrap;
}

.contact-row__preview {
  margin-top: 2px;
  font-size: 13px;
  color: var(--chat-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contact-empty {
  padding: 2rem 1rem;
  text-align: center;
  font-size: 14px;
  color: var(--chat-text-tips);
}

/* ===== 会话主区（右栏） ===== */
.chat-thread {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--chat-bg-elevated);
  border: 1px solid var(--chat-border);
  border-radius: var(--radius-xl);
  overflow: hidden;
  box-shadow: var(--color-card-shadow);
}

@media screen and (min-width: 769px) {
  .chat-thread {
    max-height: calc(90dvh - 100px);
  }
}

.thread-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--chat-border);
  flex-shrink: 0;
}

/* 会话头返回钮：仅移动端渲染（v-if isMobile），统一全站沉浸/会话头返回钮
   40px 透明圆钮 + 24px 图标规格（基准 = 搜索页沉浸头） */
.thread-head__back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:active {
    background: var(--color-active);
  }
}

.thread-head__avatar.user {
  --userImage: 32px;
  width: 32px;
  min-width: 32px;
}

.thread-head__text {
  min-width: 0;
  flex: 1;
}

.thread-head__name {
  font-size: 16px;
  font-weight: 600;
  color: var(--chat-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thread-head__sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--chat-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===== 消息流 ===== */
.thread-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 18px;
  background: var(--chat-bg-main);
}

/* 嵌入消息中心：消息区与整体一致用白底 */
.chat-page--embedded .thread-body {
  background: var(--color-card);
}

.thread-msg-group {
  margin-bottom: 4px;
}

/* 消息流居中窄列，超宽屏下内容聚拢 */
.thread-msg-group,
.thread-empty {
  max-width: 720px;
  margin-left: auto;
  margin-right: auto;
}

/* 时间分割线：12px 弱化文字，通栏居中 */
.thread-time {
  margin: 14px 0 8px;
  font-size: 12px;
  text-align: center;
  color: var(--chat-text-tips);
}

.thread-bubble-row {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  gap: 8px;
  max-width: 100%;
  margin-bottom: 10px;
}

.thread-bubble-row--self {
  flex-direction: row-reverse;
}

.thread-bubble-row__avatar.user {
  --userImage: 28px;
  width: 28px;
  min-width: 28px;
  flex-shrink: 0;
}

.thread-bubble-stack {
  display: flex;
  flex-direction: column;
  max-width: min(78%, 420px);
  min-width: 0;
}

.thread-bubble-row--self .thread-bubble-stack {
  align-items: flex-end;
}

.thread-bubble-sender {
  font-size: 11px;
  color: var(--chat-text-tips);
  margin: 0 4px 4px;
  padding: 0 2px;
}

/* 气泡：大圆角 + 朝向内侧单侧小圆角 */
.thread-bubble {
  padding: 9px 14px;
  font-size: 15px;
  line-height: 1.5;
  word-break: break-word;
  border-radius: var(--radius-xl);
}

.thread-bubble--peer {
  background: var(--chat-bubble-peer);
  color: var(--chat-text);
  border: 1px solid var(--chat-bubble-border-peer);
  border-bottom-left-radius: var(--radius-sm);
}

/* 自己的消息：主题色底白字，右对齐 */
.thread-bubble--self {
  background: var(--accent);
  color: var(--color-button);
  border: 1px solid transparent;
  border-bottom-right-radius: var(--radius-sm);
}

.thread-bubble--anon {
  border-style: dashed;
}

/* 匿名通道下自己的气泡：主题色底 + 白色虚线描边区分 */
.thread-bubble--self.thread-bubble--anon {
  border: 1px dashed rgba(255, 255, 255, 0.55);
}

.thread-bubble-row--self .thread-bubble-sender {
  text-align: right;
}

.thread-anon {
  opacity: 0.85;
}

/* 撤回提示：居中灰色胶囊 */
.thread-recalled {
  margin: 10px auto;
  width: fit-content;
  max-width: 90%;
  padding: 3px 12px;
  font-size: 12px;
  color: var(--chat-text-tips);
  background: var(--color-tag-bg);
  border-radius: var(--radius-full);
  text-align: center;
}

.thread-recall-btn {
  margin-left: 8px;
  padding: 0 4px;
  border: none;
  background: none;
  font-size: 11px;
  color: var(--chat-accent);
  cursor: pointer;
  font-family: inherit;

  &:hover {
    text-decoration: underline;
  }
}

.thread-bubble-row--self .thread-recall-btn {
  margin-left: 0;
  margin-right: 8px;
}

.thread-empty {
  text-align: center;
  padding: 3rem 1.5rem;
  font-size: 14px;
  color: var(--chat-text-secondary);
  line-height: 1.6;
}

/* ===== 输入区：通栏白底 + 上边框分割，内嵌大圆角浅灰输入区 ===== */
.thread-composer {
  flex-shrink: 0;
  padding: 10px 16px 14px;
  background: var(--color-card);
  border-top: 1px solid var(--chat-border);
}

.thread-composer__hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 8px 2px;
  padding: 4px 10px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  font-size: 12px;
  color: var(--chat-text-tips);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    color: var(--chat-text-secondary);
    background: var(--color-hover);
  }
}

.thread-composer__hint--active {
  color: var(--accent);
  background: var(--accent-soft);

  &:hover {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.thread-composer__bar {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 4px 4px 4px 6px;
  border-radius: var(--radius-xl);
  border: none;
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.thread-composer__input {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  max-height: 120px;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  line-height: 1.4;
  font-family: inherit;
  color: var(--chat-text);
  padding: 10px 4px;

  &::placeholder {
    color: var(--chat-text-tips);
  }
}

/* 移动端输入字号 ≥16px：iOS 聚焦小于 16px 的输入框会强制放大整页 */
@media (max-width: 768px) {
  .thread-composer__input {
    font-size: 16px;
  }
}

.thread-composer__send {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--radius-full);
  background: var(--accent);
  color: var(--color-button);
  cursor: pointer;
  transition:
    background 0.15s ease,
    opacity 0.15s ease,
    transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
    transform: none;
  }

  &:not(:disabled):active {
    transform: scale(0.96);
  }
}

/* 空态：未选中会话，居中淡色水印 + 一句话 */
.thread-placeholder {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem 1.5rem;
  text-align: center;
  background: var(--color-card);
  color: var(--chat-text-secondary);
}

.thread-placeholder__icon {
  color: var(--color-text-muted);
  opacity: 0.4;
  margin-bottom: 16px;
}

.thread-placeholder__title {
  font-size: 15px;
  font-weight: 500;
  color: var(--chat-text-secondary);
  margin: 0;
}

@media screen and (max-width: 768px) {
  .thread-placeholder {
    display: none;
  }
}

.lite-scrollbar {
  overflow: auto;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background-color: var(--chat-border-strong);
    border-radius: var(--radius-sm);
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

/* Xiaohongshu-style message list + chat thread. */
.chat-page,
.chat-page--embedded {
  width: 100%;
  max-width: none;
  height: 100%;
  margin: 0;
  padding: 0;
  gap: 0;
  background: transparent;
}

.contact-aside {
  border: 0;
  border-right: 1px solid var(--chat-border);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.contact-row {
  min-height: 76px;
  gap: 12px;
  padding: 13px 18px;
  border-bottom: 1px solid var(--chat-border);
  border-radius: 0;
  background: transparent;
  transition: background 140ms ease;

  &:hover,
  &--active {
    background: var(--chat-bg-highlight);
  }
}

.contact-row__avatar,
.contact-row__avatar-wrap {
  width: 48px;
  height: 48px;
  flex-basis: 48px;
}

.contact-row__meta {
  gap: 5px;
}

.contact-row__name {
  font-size: 15px;
  font-weight: 650;
}

.contact-row__preview {
  font-size: 12px;
  line-height: 1.45;
}

.contact-row__side {
  display: flex;
  min-width: 42px;
  align-self: stretch;
  flex-direction: column;
  align-items: flex-end;
  justify-content: space-between;
  padding: 4px 0;
}

.contact-row__time {
  color: var(--chat-text-secondary);
  font-size: 10px;
}

.contact-row__badge {
  display: grid;
  min-width: 18px;
  height: 18px;
  place-items: center;
  padding: 0 5px;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.chat-thread {
  border: 0;
  border-radius: 0;
  background: transparent;
}

.thread-head {
  min-height: 64px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--chat-border);
  background: transparent;
}

.thread-head__avatar {
  width: 40px;
  height: 40px;
  flex-basis: 40px;
}

.thread-head__name {
  font-size: 15px;
}

.thread-body {
  padding: 20px 22px;
  background: transparent;
}

.thread-bubble--peer {
  border-radius: 4px 16px 16px 16px;
  background: var(--chat-bg-highlight);
}

.thread-bubble--self {
  border-radius: 16px 4px 16px 16px;
}

.thread-composer {
  padding: 10px 18px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--chat-border);
  background: transparent;
}

.thread-composer__bar {
  min-height: 44px;
  padding: 4px 6px 4px 14px;
  border: 1px solid var(--chat-border-strong);
  border-radius: 999px;
  background: var(--chat-bg-main);
}

.thread-composer__input {
  min-height: 32px;
  font-size: 15px;
}

.thread-composer__emoji {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--chat-text-secondary);
  cursor: pointer;
}

.thread-composer__send {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
}

@media screen and (max-width: 768px) {
  .contact-row {
    min-height: 78px;
    padding: 13px 16px;
  }

  .thread-head {
    min-height: 58px;
    padding: 8px 12px;
  }

  .thread-body {
    padding: 16px 13px;
  }

  .thread-composer {
    padding-right: 10px;
    padding-left: 10px;
  }
}
</style>
