<script setup lang="ts">
import type { Contact } from '@/composables/useChat'
import { Icon } from '@iconify/vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getInfoById } from '@/api/info/getInfo'
import { showMsg } from '@/components/MessageBox'
import ChatThread from '@/components/messages/ChatThread.vue'
import ConversationList from '@/components/messages/ConversationList.vue'
import NewChatDialog from '@/components/messages/NewChatDialog.vue'
import { useChat } from '@/composables/useChat'
import { useUserStore } from '@/store/userStore'
import { canRecallMessage } from '@/utils/chatAnonymous'

defineOptions({ name: 'ChatView' })

const props = withDefaults(
  defineProps<{
    /** 嵌入消息中心时铺满父容器 */
    embedded?: boolean
    /** 当前是否位于私信 Tab */
    active?: boolean
  }>(),
  {
    embedded: false,
    active: true,
  },
)

const emit = defineEmits<{
  notices: []
}>()

const route = useRoute()
const { userInfo } = useUserStore()
const {
  on,
  off,
  contacts,
  chatHistory,
  sendChatMessage,
  recallMessage,
  selectContact: selectChatContact,
  addContact,
  current,
  chatNum,
  isAnonymousMode,
  setAnonymousMode,
  leaveCurrentView,
  connect,
} = useChat()

const draft = ref('')
const newChatOpen = ref(false)
const isMobile = ref(false)
const keyboardInset = ref(0)
const mobilePane = ref<'list' | 'thread'>('list')
let routeRequestSequence = 0

const activeConversationKey = computed(() => (
  current.conversationKey || (current.userID ? `${current.userID}-${Boolean(current.threadAnonymous)}` : '')
))

const showConversationList = computed(() => !isMobile.value || mobilePane.value === 'list')
const showChatContent = computed(() => !isMobile.value || mobilePane.value === 'thread')

function updateIsMobile() {
  isMobile.value = window.innerWidth <= 768
  if (isMobile.value)
    mobilePane.value = 'list'
}

function syncKeyboardInset() {
  if (!isMobile.value || mobilePane.value !== 'thread') {
    keyboardInset.value = 0
    return
  }

  const viewport = window.visualViewport
  if (!viewport) {
    keyboardInset.value = 0
    return
  }

  keyboardInset.value = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
}

function onVisualViewportChange() {
  syncKeyboardInset()
}

function onMessageAck(data: { code: number, msg: string }) {
  if (data.code !== 0)
    return
  const message = `消息发送失败：${data.msg || '请稍后重试'}`
  console.error(message, data)
  showMsg(message)
}

function toastError(message: string, error?: unknown) {
  console.error(message, error)
  showMsg(message)
}

async function selectContact(contact: Contact) {
  draft.value = ''
  try {
    await selectChatContact(contact)
    if (isMobile.value)
      mobilePane.value = 'thread'
  }
  catch (error) {
    toastError('联系人切换失败，请稍后重试', error)
  }
}

function backToContacts() {
  mobilePane.value = 'list'
  keyboardInset.value = 0
}

function sendMessage() {
  const content = draft.value.trim()
  if (!content)
    return

  try {
    if (!sendChatMessage(content)) {
      showMsg('消息发送失败，请检查网络后重试')
      return
    }
    draft.value = ''
  }
  catch (error) {
    toastError('消息发送失败，请稍后重试', error)
  }
}

async function handleRecall(messageId: number) {
  const entry = chatHistory.find(item => item.chatMsgID === messageId)
  if (!entry || !canRecallMessage(entry, userInfo.userID))
    return

  try {
    const ok = await recallMessage(messageId)
    if (!ok)
      showMsg('撤回失败，请稍后重试')
  }
  catch (error) {
    toastError('撤回失败，请稍后重试', error)
  }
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

  const existing = contacts.find(contact => (
    contact.userID === current.userID && contact.threadAnonymous
  ))
  if (existing) {
    void selectContact(existing)
    return
  }

  addContact({ ...current }, { threadAnonymous: true })
  const created = contacts.find(contact => (
    contact.userID === current.userID && contact.threadAnonymous
  ))
  if (created)
    void selectContact(created)
}

function startConversation(user: Contact) {
  if (user.userID === userInfo.userID) {
    showMsg('不能给自己发私信哦')
    return
  }

  addContact(user)
  const created = contacts.find(contact => (
    contact.userID === user.userID && !contact.threadAnonymous
  ))
  if (created)
    void selectContact(created)
}

function queryString(value: unknown) {
  return Array.isArray(value) ? value[0] : value
}

async function openContactFromRoute() {
  const rawId = queryString(route.query.user)
  const userId = Number(rawId)
  const anonymous = queryString(route.query.anonymous) === '1'
  const sequence = ++routeRequestSequence

  if (!rawId || !Number.isFinite(userId) || userId <= 0) {
    toastError('私信链接无效')
    return
  }
  if (userId === userInfo.userID) {
    toastError('不能给自己发私信哦')
    return
  }

  try {
    const info = await getInfoById(userId)
    if (sequence !== routeRequestSequence)
      return

    const contact: Contact = {
      ...info,
      identity: info.identity || '',
      unRead: 0,
    }
    addContact(contact, { threadAnonymous: anonymous })
    const opened = contacts.find(item => (
      item.userID === userId && Boolean(item.threadAnonymous) === anonymous
    ))
    if (opened)
      await selectContact(opened)
  }
  catch (error) {
    if (sequence !== routeRequestSequence)
      return
    toastError('无法打开该私信，请稍后重试', error)
  }
}

watch(
  () => props.active,
  (active) => {
    if (active && isMobile.value) {
      mobilePane.value = 'list'
      keyboardInset.value = 0
    }
  },
)

watch(
  () => current.userID,
  (userId) => {
    if (isMobile.value && userId)
      mobilePane.value = 'thread'
  },
)

watch([isMobile, mobilePane], () => {
  syncKeyboardInset()
})

watch(
  () => [route.query.user, route.query.anonymous],
  () => {
    if (route.query.user)
      void openContactFromRoute()
  },
)

onMounted(() => {
  updateIsMobile()
  syncKeyboardInset()
  window.addEventListener('resize', updateIsMobile)
  window.visualViewport?.addEventListener('resize', onVisualViewportChange)
  window.visualViewport?.addEventListener('scroll', onVisualViewportChange)

  on('MessageAck', onMessageAck)
  connect()

  if (route.query.user) {
    void openContactFromRoute()
    return
  }

  if (!isMobile.value && current.userID)
    void selectContact(current)
})

onUnmounted(() => {
  routeRequestSequence += 1
  window.removeEventListener('resize', updateIsMobile)
  window.visualViewport?.removeEventListener('resize', onVisualViewportChange)
  window.visualViewport?.removeEventListener('scroll', onVisualViewportChange)
  off('MessageAck', onMessageAck)
  void leaveCurrentView()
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
  >
    <ConversationList
      v-show="showConversationList"
      :contacts="contacts"
      :active-conversation-key="activeConversationKey"
      :unread-chat="chatNum"
      @select="selectContact"
      @add="newChatOpen = true"
      @notices="emit('notices')"
    />

    <section v-show="showChatContent" class="chat-content">
      <ChatThread
        v-if="current.userID"
        :contact="current"
        :history="chatHistory"
        :current-user-id="userInfo.userID"
        :current-user-name="userInfo.name"
        :current-user-avatar="userInfo.avatarURL"
        :anonymous-mode="isAnonymousMode"
        :draft="draft"
        :mobile="isMobile"
        :keyboard-inset="keyboardInset"
        @back="backToContacts"
        @update:draft="draft = $event"
        @send="sendMessage"
        @recall="handleRecall"
        @toggle-anonymous="toggleAnonymousMode"
      />

      <div v-else class="chat-placeholder">
        <span class="chat-placeholder__icon">
          <Icon icon="tabler:message-circle-2" width="31" height="31" aria-hidden="true" />
        </span>
        <h2 class="chat-placeholder__title">选择一段会话</h2>
        <p class="chat-placeholder__hint">在左侧选择联系人，或发起一段新的私信</p>
        <button type="button" class="chat-placeholder__action" @click="newChatOpen = true">
          <Icon icon="tabler:plus" width="17" height="17" aria-hidden="true" />
          发起私信
        </button>
      </div>
    </section>

    <NewChatDialog v-model="newChatOpen" @select="startConversation" />
  </div>
</template>

<style scoped lang="scss">
.chat-page {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--color-card);
}

.chat-content {
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.chat-placeholder {
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 32px 24px;
  background: var(--color-card);
  text-align: center;
}

.chat-placeholder__icon {
  display: grid;
  width: 62px;
  height: 62px;
  margin-bottom: 16px;
  place-items: center;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--chat-text-tips);
}

.chat-placeholder__title {
  margin: 0 0 7px;
  color: var(--chat-text);
  font-size: 16px;
  font-weight: 650;
}

.chat-placeholder__hint {
  max-width: 300px;
  margin: 0;
  color: var(--chat-text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.chat-placeholder__action {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  margin-top: 18px;
  white-space: nowrap;
  padding: 8px 15px;
  border: 1px solid var(--chat-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
}

@media screen and (max-width: 768px) {
  .chat-page {
    height: auto;
    min-height: calc(100vh - 188px);
    min-height: calc(100dvh - 188px);
    overflow: visible;
    background: transparent;
  }

  .chat-page--mobile-list .chat-content,
  .chat-page--mobile-thread .conversation-pane {
    display: none;
  }

  .chat-page--embedded :deep(.conversation-header) {
    min-height: 48px;
    justify-content: flex-end;
    padding: 0 12px;
  }

  .chat-page--embedded :deep(.conversation-header__title) {
    display: none;
  }

  .chat-page--mobile-thread .chat-content {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: block;
    width: 100%;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    background: var(--color-card);
  }

  .chat-placeholder {
    display: none;
  }
}
</style>
