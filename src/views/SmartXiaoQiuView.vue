<script setup lang="ts">
import type { Ref } from 'vue'
import type { BootstrapMessage, ConversationSummary } from '@/api/opsagent/conversation'
import type { Suggestion } from '@/api/opsagent/suggestions'
import type { TimelineItem, TimelinePostDraft, TimelineUser } from '@/composables/useOpsAgentStream'
import { Icon } from '@iconify/vue'
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  deleteConversation,
  fetchConversationBootstrap,
  fetchConversationMessages,
  fetchConversations,
  renameConversation,
} from '@/api/opsagent/conversation'
import { OpsAgentRequestError, shouldRebootstrapAfterTaskError } from '@/api/opsagent/errors'
import { fetchSuggestions, submitMessageFeedback } from '@/api/opsagent/suggestions'
import { showMsg } from '@/components/MessageBox'
import BanBanner from '@/components/smart-xiaoqiu/BanBanner.vue'
import ConversationSidebar from '@/components/smart-xiaoqiu/ConversationSidebar.vue'
import MemoryDrawer from '@/components/smart-xiaoqiu/MemoryDrawer.vue'
import RpsGame from '@/components/smart-xiaoqiu/RpsGame.vue'
import SmartXiaoQiuTimeline from '@/components/smart-xiaoqiu/SmartXiaoQiuTimeline.vue'
import { useOpsAgentStream } from '@/composables/useOpsAgentStream'
import { useXiaoQiuSpeech } from '@/composables/useXiaoQiuSpeech'

const DRAFT_KEY = 'xq:draft'

const route = useRoute()
const router = useRouter()
const isPC = inject<Ref<boolean>>('isPC', ref(false))

/** PC 会话侧栏开合：默认关闭（对齐主流 AI 对话页），左上角开关切换 */
const sidebarDesktop = ref(false)
const sidebarOpen = ref(false)

/** 沉浸头部返回钮：有上级历史则返回（通常是发起跳转的页面），直链进入回首页 */
function backFromXiaoQiu() {
  const state = window.history.state as { back?: string } | null
  if (state?.back)
    router.back()
  else
    router.replace({ path: '/' })
}

function toggleDesktopSidebar() {
  if (isPC.value)
    sidebarDesktop.value = !sidebarDesktop.value
  else
    sidebarOpen.value = true
}

const draft = ref('')
const historyDiv = useTemplateRef('historyDiv')
const composerInput = useTemplateRef('composerInput')
const sessionId = ref('')
const sessionReady = ref(false)
const bootstrapError = ref('')

const conversations = ref<ConversationSummary[]>([])
const convLoading = ref(false)
const memoryOpen = ref(false)
const rpsOpen = ref(false)
const suggestions = ref<Suggestion[]>([])
const ratings = ref<Record<string, 1 | -1>>({})

// 410 会话失效：当前会话在服务端已不可用，需换新会话后才能再发送
const sessionInvalid = ref(false)
// 失效提示条被手动关闭后不再重复弹出，重试或换新会话时复位
const expiredBarClosed = ref(false)
const showExpiredBar = computed(() => sessionInvalid.value && !expiredBarClosed.value)
// 失效时未送达的消息文本，供提示条上的重试复用
const pendingRetryText = ref('')

// 贴底跟随：用户上翻时不再强制拉底，提供"回到底部"
const stickToBottom = ref(true)
const showJumpToBottom = ref(false)

const {
  timeline,
  globalError,
  streamError,
  isStreaming,
  sendAgentMessage,
  pushUserMessage,
  seedWelcomeMessages,
  abort,
} = useOpsAgentStream()

const speech = useXiaoQiuSpeech()
const { options: speechOptions, enabled: speechEnabled, voiceId, language: speechLang, status: speechStatus } = speech
const languageNames: Record<string, string> = {
  all_zh: '中文',
  zh: '中英混读',
  en: '英语',
  all_ja: '日语',
  ja: '日英混读',
  all_yue: '粤语',
  yue: '粤英混读',
  all_ko: '韩语',
  ko: '韩英混读',
  auto: '自动识别',
  auto_yue: '自动识别（粤语）',
}

watch(sessionId, speech.stop)

function stopReply() {
  speech.stop()
  abort()
}

const showSuggestions = computed(() =>
  suggestions.value.length > 0 && !isStreaming.value && timeline.value.length <= 1)

/** 空会话（对齐主流 AI 对话首屏）：问候语 + 输入框 + 建议问题居中在屏幕中央 */
const isEmptyChat = computed(() => timeline.value.length === 0 && !isStreaming.value)

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 5)
    return '夜深了，想聊点什么？'
  if (h < 11)
    return '早上好，想聊点什么？'
  if (h < 14)
    return '中午好，想聊点什么？'
  if (h < 18)
    return '下午好，想聊点什么？'
  return '晚上好，想聊点什么？'
})

const xiaoQiuAvatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

function scrollToBottom(force = false) {
  if (!force && !stickToBottom.value)
    return
  nextTick(() => {
    const el = historyDiv.value
    if (el)
      el.scrollTop = el.scrollHeight
  })
}

function onChatScroll() {
  const el = historyDiv.value
  if (!el)
    return
  const distance = el.scrollHeight - el.scrollTop - el.clientHeight
  stickToBottom.value = distance < 120
  showJumpToBottom.value = distance > 400
}

/** 流式文本节流帧写完 DOM 后补一次跟随滚动（用户上翻时 stickToBottom 已自然断开） */
function onStreamRendered() {
  scrollToBottom()
}

function jumpToBottom() {
  const el = historyDiv.value
  if (!el)
    return
  stickToBottom.value = true
  showJumpToBottom.value = false
  el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
}

function autoResizeComposer() {
  const el = composerInput.value
  if (!el)
    return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`
}

/** Enter 发送 / Shift+Enter 换行；中文输入法组词阶段的 Enter 不发送 */
function onComposerKeydown(e: KeyboardEvent) {
  if (e.isComposing)
    return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void sendMessage()
  }
}

function fallbackAssistantText() {
  return '服务暂时不可用，请稍后重试。若多次失败，可检查网络或稍后再打开本页。'
}

/** 消息时间：24 小时制 H:MM。旧实现 toLocaleTimeString().slice(0,5) 在 en-US 下会截出"9:46:"尾随冒号 */
function formatTimeShort(d: Date) {
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function newSessionId() {
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function bootstrapMessagesToTimeline(messages: BootstrapMessage[]): TimelineItem[] {
  const out: TimelineItem[] = []
  for (const m of messages) {
    const role = m.role
    // 历史消息拿不到原始时刻，time 留空（渲染处对空值不渲染时间元素），不再统一打当前时间造成失真
    if (role === 'user') {
      out.push({
        kind: 'user',
        id: newId('u'),
        text: m.content,
        time: '',
      })
    }
    else if (role === 'assistant') {
      out.push({
        kind: 'assistant',
        id: newId('as'),
        text: m.content,
        time: '',
        status: 'done',
      })
    }
  }
  return out
}

async function refreshConversations(opts?: { silent?: boolean }) {
  // silent：后台静默同步（发送完成后、已有数据的首载），不进交互加载态，侧栏按钮不禁用不闪烁
  const silent = opts?.silent ?? false
  if (!silent)
    convLoading.value = true
  try {
    conversations.value = await fetchConversations(50)
  }
  catch (e) {
    console.error(e)
  }
  finally {
    if (!silent)
      convLoading.value = false
  }
}

async function loadSuggestions() {
  try {
    suggestions.value = (await fetchSuggestions()).slice(0, 4)
  }
  catch {
    suggestions.value = []
  }
}

/** initialId：深链/恢复指定会话；不传则服务端恢复最近会话 */
async function runBootstrap(initialId?: string) {
  bootstrapError.value = ''
  sessionReady.value = false
  try {
    let data
    if (initialId) {
      try {
        data = await fetchConversationBootstrap(initialId)
      }
      catch (e) {
        // 深链指向已删除/已结束的会话：回落到"恢复最近会话"
        if (e instanceof OpsAgentRequestError && (e.httpStatus === 410 || e.httpStatus === 404))
          data = await fetchConversationBootstrap()
        else
          throw e
      }
    }
    else {
      data = await fetchConversationBootstrap()
    }
    sessionId.value = data.session_id
    clearExpiredState()
    const msgs = data.messages ?? []
    if (msgs.length > 0)
      timeline.value = bootstrapMessagesToTimeline(msgs)
    else
      timeline.value = []
    if (timeline.value.length === 0)
      seedWelcomeMessages()
    sessionReady.value = true
    void loadSuggestions()
  }
  finally {
    stickToBottom.value = true
    scrollToBottom(true)
  }
}

/** 会话切换/重建后统一复位失效标记与提示条 */
function clearExpiredState() {
  sessionInvalid.value = false
  expiredBarClosed.value = false
  pendingRetryText.value = ''
}

/** 懒创建：仅预热并切换到新会话（不 seed 欢迎语），供发送时兜底 */
async function ensureFreshSession(): Promise<string> {
  const freshId = newSessionId()
  await fetchConversationBootstrap(freshId)
  sessionId.value = freshId
  timeline.value = []
  ratings.value = {}
  clearExpiredState()
  return freshId
}

async function startNewChat() {
  if (isStreaming.value) {
    showMsg('小秋正在回复，请先停止或等待完成。')
    return
  }
  try {
    await ensureFreshSession()
    seedWelcomeMessages()
    void loadSuggestions()
    sidebarOpen.value = false
    void refreshConversations()
    scrollToBottom(true)
  }
  catch (e) {
    console.error(e)
    showMsg('开启新对话失败，请稍后重试。')
  }
}

async function switchTo(id: string) {
  if (id === sessionId.value) {
    sidebarOpen.value = false
    return
  }
  if (isStreaming.value) {
    showMsg('小秋正在回复，请先停止或等待完成。')
    return
  }
  try {
    const data = await fetchConversationMessages(id)
    sessionId.value = data.session_id
    clearExpiredState()
    ratings.value = {}
    const msgs = data.messages ?? []
    timeline.value = msgs.length > 0 ? bootstrapMessagesToTimeline(msgs) : []
    if (msgs.length === 0)
      seedWelcomeMessages()
    suggestions.value = []
    sidebarOpen.value = false
    scrollToBottom(true)
  }
  catch (e) {
    console.error(e)
    showMsg('加载历史对话失败。')
  }
}

async function onRename(id: string, title: string) {
  try {
    await renameConversation(id, title)
    conversations.value = conversations.value.map(c =>
      c.session_id === id ? { ...c, title } : c)
  }
  catch (e) {
    console.error(e)
    showMsg('重命名失败，请稍后重试。')
  }
}

async function onRemove(id: string) {
  try {
    await deleteConversation(id)
    conversations.value = conversations.value.filter(c => c.session_id !== id)
    if (id === sessionId.value) {
      // 删除当前会话：回到空态首屏，不自动新建；首条消息发出时再懒创建会话
      sessionId.value = ''
      timeline.value = []
      ratings.value = {}
      sidebarOpen.value = false
      showMsg('会话已删除', 'success')
    }
  }
  catch (e) {
    console.error(e)
    showMsg('删除失败，请稍后重试。')
  }
}

async function onFeedback(runId: string, rating: 1 | -1) {
  if (ratings.value[runId] === rating)
    return
  try {
    await submitMessageFeedback(runId, sessionId.value, rating)
    ratings.value = { ...ratings.value, [runId]: rating }
    showMsg(rating === 1 ? '感谢反馈，对小秋是鼓励。' : '收到，我们会改进小秋的回答质量。')
  }
  catch (e) {
    console.error(e)
    showMsg('反馈提交失败，请稍后重试。')
  }
}

function onSuggestion(s: Suggestion) {
  if (isStreaming.value || !sessionReady.value)
    return
  draft.value = s.text
  void sendMessage()
}

/** 发送完成后的会话列表同步：两次都静默，流式回复期间侧栏零抖动、零禁用 */
function schedulePostSendRefresh() {
  void refreshConversations({ silent: true })
  setTimeout(() => {
    void refreshConversations({ silent: true })
  }, 8000)
}

async function sendMessage() {
  const content = draft.value.trim()
  if (!content || isStreaming.value || !sessionReady.value)
    return

  // 删除会话后的空态：首条消息发出时才懒创建新会话
  if (!sessionId.value)
    await ensureFreshSession()

  const spoken = speech.prepare()
  pushUserMessage(content)
  draft.value = ''
  suggestions.value = []
  scrollToBottom(true)

  try {
    await sendAgentMessage({
      sessionId: sessionId.value,
      task: content,
      speech: spoken?.speech,
      onSpeech: spoken?.onSpeech,
      onAfterUpdate: () => scrollToBottom(),
    })
    spoken?.finish()
    schedulePostSendRefresh()
  }
  catch (e) {
    speech.stop()
    console.error(e)
    if (e instanceof OpsAgentRequestError && e.httpStatus === 410) {
      // 会话失效不再清空时间线：未送达的消息标 failed 留在屏上，由提示条与行内重试接手
      markLastUserFailed()
      sessionInvalid.value = true
      expiredBarClosed.value = false
      pendingRetryText.value = content
      scrollToBottom()
      return
    }
    if (e instanceof OpsAgentRequestError && shouldRebootstrapAfterTaskError(e.businessCode, e.message)) {
      try {
        await runBootstrap()
        // 重新同步后仍把未送达的消息标 failed 留在屏上，供行内重试，不再静默吞掉
        timeline.value = [
          ...timeline.value,
          {
            kind: 'user',
            id: newId('u'),
            text: content,
            time: '',
            status: 'failed',
          },
        ]
        showMsg('会话已失效，已重新同步，可点击消息旁的重试再次发送。')
      }
      catch (inner) {
        console.error(inner)
        showMsg('会话同步失败，请刷新页面后重试。')
      }
      return
    }
    showMsg('发送失败，请检查网络后重试。')
    timeline.value = [
      ...timeline.value,
      {
        kind: 'assistant',
        id: `err-${Date.now()}`,
        text: fallbackAssistantText(),
        time: formatTimeShort(new Date()),
        status: 'error',
      },
    ]
    scrollToBottom()
  }
  finally {
    autoResizeComposer()
  }
}

/** 把最近一条用户消息标记为 failed：发送未送达时保留在屏上并提供行内重试 */
function markLastUserFailed() {
  const items = [...timeline.value]
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (it.kind !== 'user')
      continue
    items[i] = { ...it, status: 'failed' }
    timeline.value = items
    return
  }
}

/** 行内重试：同一文本走正常发送路径；原失败消息移除，以重试的新消息呈现 */
async function onRetryUser(item: TimelineUser) {
  if (isStreaming.value)
    return
  const text = item.text
  if (sessionInvalid.value) {
    // 失效会话不可复用：先懒创建新会话（会重建时间线），再重发原文
    try {
      await ensureFreshSession()
    }
    catch (e) {
      console.error(e)
      showMsg('新会话创建失败，请稍后重试。')
      return
    }
  }
  else {
    timeline.value = timeline.value.filter(it => it.id !== item.id)
  }
  draft.value = text
  await sendMessage()
}

/** 失效提示条上的重试：换新会话后重发未送达的原文 */
async function retryExpiredMessage() {
  const text = pendingRetryText.value
  if (!text || isStreaming.value)
    return
  try {
    await ensureFreshSession()
  }
  catch (e) {
    console.error(e)
    showMsg('新会话创建失败，请稍后重试。')
    return
  }
  draft.value = text
  await sendMessage()
}

function startNewChatAfterExpire() {
  clearExpiredState()
  void startNewChat()
}

function dismissExpiredBar() {
  expiredBarClosed.value = true
}

function dismissStreamError() {
  streamError.value = ''
}

// URL 深链：会话选择写入 ?c=<session_id>，刷新/分享可恢复
watch(sessionId, (id) => {
  if (id && route.query.c !== id)
    router.replace({ query: { ...route.query, c: id } })
})

// 草稿持久化：误触返回/刷新不丢输入
watch(draft, (v) => {
  try {
    if (v)
      sessionStorage.setItem(DRAFT_KEY, v)
    else
      sessionStorage.removeItem(DRAFT_KEY)
  }
  catch {
    /* 存储不可用时静默 */
  }
})

// 移动端会话抽屉打开时锁页面滚动 + ESC 关闭
watch(sidebarOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && sidebarOpen.value) {
    sidebarOpen.value = false
    e.stopPropagation()
  }
}

/** 无深链进入：不建会话也不恢复最近会话，直接进入空闲空态（首条消息发出时才懒创建） */
function enterIdleState() {
  bootstrapError.value = ''
  sessionId.value = ''
  sessionReady.value = true
  timeline.value = []
  clearExpiredState()
  void loadSuggestions()
}

onMounted(() => {
  const restored = sessionStorage.getItem(DRAFT_KEY)
  if (restored)
    draft.value = restored
  const deepLinkId = typeof route.query.c === 'string' ? route.query.c : ''
  if (deepLinkId) {
    runBootstrap(deepLinkId).catch((e) => {
      console.error(e)
      bootstrapError.value = e instanceof Error ? e.message : '无法连接对话服务'
      sessionReady.value = false
    })
  }
  else {
    enterIdleState()
  }
  // 已有数据时静默加载，避免首屏侧栏进入交互加载态
  void refreshConversations({ silent: conversations.value.length > 0 })
  window.addEventListener('keydown', onGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  document.body.style.overflow = ''
})

function onDraftUpdate(updated: TimelinePostDraft) {
  const idx = timeline.value.findIndex(it => it.kind === 'post_draft' && it.id === updated.id)
  if (idx < 0)
    return
  const newTimeline = [...timeline.value]
  newTimeline[idx] = updated
  timeline.value = newTimeline
}
</script>

<template>
  <div class="smart-page">
    <div class="page-shell">
      <aside class="side-desktop" :class="{ 'side-desktop--open': sidebarDesktop }">
        <ConversationSidebar
          :conversations="conversations"
          :active-id="sessionId"
          :loading="convLoading"
          @select="switchTo"
          @create="startNewChat"
          @rename="onRename"
          @remove="onRemove"
        />
      </aside>

      <Teleport to="body">
        <div v-if="sidebarOpen" class="side-mobile-mask xq-teleport" @click="sidebarOpen = false">
          <div class="side-mobile-panel" role="dialog" aria-label="历史对话" @click.stop>
            <ConversationSidebar
              :conversations="conversations"
              :active-id="sessionId"
              :loading="convLoading"
              @select="switchTo"
              @create="startNewChat"
              @rename="onRename"
              @remove="onRemove"
              @close="sidebarOpen = false"
            />
          </div>
        </div>
      </Teleport>

      <div class="chat-column">
        <header class="top-bar">
          <div class="brand">
            <!-- 移动端沉浸接管全局顶栏后，返回上级的出口（直链进入回首页） -->
            <button
              v-if="!isPC"
              type="button"
              class="icon-back"
              aria-label="返回"
              @click="backFromXiaoQiu"
            >
              <Icon icon="tabler:chevron-left" width="24" height="24" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="icon-menu"
              aria-label="切换历史对话侧栏"
              :aria-expanded="isPC ? sidebarDesktop : sidebarOpen"
              @click="toggleDesktopSidebar"
            >
              <Icon icon="tabler:layout-sidebar" width="18" height="18" aria-hidden="true" />
            </button>
            <img class="brand-avatar" :src="xiaoQiuAvatarUrl" alt="小秋头像" width="40" height="40">
            <div class="brand-copy">
              <h1>小秋</h1>
              <p v-if="isStreaming" class="status live" aria-live="polite">
                正在思考与整理回复…
              </p>
              <p v-else-if="sessionReady" class="status">
                你的好搭档
              </p>
              <p v-else class="status pending">
                正在连接…
              </p>
            </div>
          </div>
          <div class="top-actions">
            <button type="button" class="ghost-btn" aria-label="查看小秋记住的记忆" @click="memoryOpen = true">
              <Icon icon="tabler:bulb" width="15" height="15" aria-hidden="true" />
              <span class="btn-text">记忆</span>
            </button>
            <button type="button" class="ghost-btn" aria-label="玩剪刀石头布，输了封号五分钟" @click="rpsOpen = true">
              <Icon icon="tabler:scissors" width="15" height="15" aria-hidden="true" />
              <span class="btn-text">猜拳</span>
            </button>
            <button
              type="button"
              class="ghost-btn"
              aria-label="开启新对话"
              :disabled="!sessionReady || isStreaming"
              @click="startNewChat"
            >
              <Icon icon="tabler:plus" width="16" height="16" aria-hidden="true" />
              <span class="btn-text">新对话</span>
            </button>
          </div>
        </header>

        <div class="chat-wrap">
          <!-- 连接级错误（超时/断流/已停止等）：可关闭轻提示，不追加第二条助手气泡 -->
          <div v-if="streamError" class="alert-bar notice-bar" role="alert">
            <span class="notice-bar__text">{{ streamError }}</span>
            <button type="button" class="notice-bar__close" aria-label="关闭提示" @click="dismissStreamError">
              <Icon icon="tabler:x" width="14" height="14" aria-hidden="true" />
            </button>
          </div>
          <!-- 会话失效（410）：未送达消息可重试或换新对话 -->
          <div v-if="showExpiredBar" class="alert-bar notice-bar" role="alert">
            <span class="notice-bar__text">会话已失效，最近一条消息未送达</span>
            <span class="notice-bar__actions">
              <button type="button" class="notice-bar__action" @click="retryExpiredMessage">重试</button>
              <button type="button" class="notice-bar__action" @click="startNewChatAfterExpire">开新对话</button>
              <button type="button" class="notice-bar__close" aria-label="关闭提示" @click="dismissExpiredBar">
                <Icon icon="tabler:x" width="14" height="14" aria-hidden="true" />
              </button>
            </span>
          </div>
          <main
            ref="historyDiv"
            class="lite-scrollbar chat-scroll"
            @scroll.passive="onChatScroll"
          >
            <div class="chat-inner">
              <!-- 空会话首屏：问候 + 输入框 + 建议问题居中（对齐主流 AI 对话产品） -->
              <div v-if="isEmptyChat" class="chat-hero">
                <div class="chat-hero__greeting">
                  <span class="chat-hero__dot" aria-hidden="true" />
                  <h2>{{ greeting }}</h2>
                </div>
                <div v-if="speechEnabled && speechOptions" class="speech-prefs">
                  <span>实时语音 · 直接回答，暂停工具调用</span>
                  <label>音色
                    <select v-model="voiceId" aria-label="朗读音色">
                      <option v-for="v in speechOptions.voices" :key="v.voice_id" :value="v.voice_id">{{ v.name }}</option>
                    </select>
                  </label>
                  <label>语种
                    <select v-model="speechLang" aria-label="朗读语种">
                      <option v-for="lang in speechOptions.languages" :key="lang" :value="lang">{{ languageNames[lang] || lang }}</option>
                    </select>
                  </label>
                </div>
                <div v-if="speechStatus" class="speech-status" role="status">
                  {{ speechStatus }}
                </div>
                <div class="composer composer--hero">
                  <textarea
                    v-model="draft"
                    class="composer-input"
                    name="message"
                    rows="2"
                    placeholder="问我任何与论坛相关的问题…"
                    autocomplete="off"
                    :disabled="!sessionReady"
                    aria-label="向小秋提问"
                    @keydown="onComposerKeydown"
                    @input="autoResizeComposer"
                  />
                  <div class="composer-actions">
                    <button
                      v-if="speechOptions"
                      type="button"
                      class="icon-btn speech-toggle"
                      :class="{ on: speechEnabled }"
                      :aria-pressed="speechEnabled"
                      :aria-label="speechEnabled ? '关闭实时语音' : '开启实时语音'"
                      :title="speechEnabled ? '关闭实时语音' : '开启实时语音'"
                      @click="speech.toggle"
                    >
                      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M4 9h4l5-4v14l-5-4H4z" />
                        <path v-if="speechEnabled" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
                        <path v-else d="m17 10 4 4m0-4-4 4" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="send-btn"
                      aria-label="发送"
                      title="发送"
                      :disabled="!sessionReady || isStreaming || !draft.trim()"
                      @click="sendMessage"
                    >
                      <Icon icon="tabler:arrow-up" width="18" height="18" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p class="composer-hint">
                  <span class="hint"><kbd>Enter</kbd> 发送</span>
                  <span class="hint"><kbd>Shift</kbd><i>+</i><kbd>Enter</kbd> 换行</span>
                  <span class="hint">帖子链接在新标签页打开</span>
                </p>
                <div v-if="showSuggestions" class="chat-hero__sugs" aria-label="你可以试试">
                  <button
                    v-for="s in suggestions"
                    :key="s.text"
                    type="button"
                    class="sug-card"
                    @click="onSuggestion(s)"
                  >
                    {{ s.text }}
                  </button>
                </div>
              </div>
              <SmartXiaoQiuTimeline
                v-if="!isEmptyChat"
                :items="timeline"
                :ratings="ratings"
                :streaming="isStreaming"
                :speech-available="!!speechOptions"
                :replay-id="speech.replayId.value"
                @replay="(id, text) => speech.replay(sessionId, id, text)"
                @draft-update="onDraftUpdate"
                @feedback="onFeedback"
                @rendered="onStreamRendered"
                @retry="onRetryUser"
              />
            </div>
          </main>

          <button
            v-if="showJumpToBottom"
            type="button"
            class="jump-bottom"
            aria-label="回到底部"
            @click="jumpToBottom"
          >
            <Icon icon="tabler:arrow-down" width="16" height="16" aria-hidden="true" />
          </button>
        </div>

        <div v-if="bootstrapError || globalError" class="alert-bar" role="alert">
          {{ bootstrapError || globalError }}
        </div>

        <div v-if="showSuggestions && !isEmptyChat" v-scroll-fade class="lite-scrollbar sug-row" style="--xfade-bg: var(--color-bg)" aria-label="你可以试试">
          <button
            v-for="s in suggestions"
            :key="s.text"
            type="button"
            class="sug-chip"
            @click="onSuggestion(s)"
          >
            {{ s.text }}
          </button>
        </div>

        <footer v-if="!isEmptyChat" class="composer-shell">
          <div v-if="speechEnabled && speechOptions" class="speech-prefs">
            <span>实时语音 · 直接回答，暂停工具调用</span>
            <label>音色
              <select v-model="voiceId" aria-label="朗读音色">
                <option v-for="v in speechOptions.voices" :key="v.voice_id" :value="v.voice_id">{{ v.name }}</option>
              </select>
            </label>
            <label>语种
              <select v-model="speechLang" aria-label="朗读语种">
                <option v-for="lang in speechOptions.languages" :key="lang" :value="lang">{{ languageNames[lang] || lang }}</option>
              </select>
            </label>
          </div>
          <div v-if="speechStatus" class="speech-status" role="status">
            {{ speechStatus }}
          </div>
          <div class="composer">
            <textarea
              ref="composerInput"
              v-model="draft"
              class="composer-input"
              name="message"
              rows="1"
              placeholder="问我任何与论坛相关的问题…"
              autocomplete="off"
              :disabled="!sessionReady"
              aria-label="向小秋提问"
              @keydown="onComposerKeydown"
              @input="autoResizeComposer"
            />
            <div class="composer-actions">
              <button
                v-if="speechOptions"
                type="button"
                class="icon-btn speech-toggle"
                :class="{ on: speechEnabled }"
                :aria-pressed="speechEnabled"
                :aria-label="speechEnabled ? '关闭实时语音' : '开启实时语音'"
                :title="speechEnabled ? '关闭实时语音' : '开启实时语音'"
                @click="speech.toggle"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M4 9h4l5-4v14l-5-4H4z" />
                  <path v-if="speechEnabled" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
                  <path v-else d="m17 10 4 4m0-4-4 4" />
                </svg>
              </button>
              <button
                v-if="isStreaming"
                type="button"
                class="icon-btn stop"
                aria-label="停止生成"
                title="停止生成"
                @click="stopReply"
              >
                <Icon icon="tabler:player-stop-filled" width="18" height="18" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="send-btn"
                aria-label="发送"
                title="发送"
                :disabled="!sessionReady || isStreaming || !draft.trim()"
                @click="sendMessage"
              >
                <Icon icon="tabler:arrow-up" width="18" height="18" aria-hidden="true" />
              </button>
            </div>
          </div>
          <p class="composer-hint">
            <span class="hint"><kbd>Enter</kbd> 发送</span>
            <span class="hint"><kbd>Shift</kbd><i>+</i><kbd>Enter</kbd> 换行</span>
            <span class="hint">帖子链接在新标签页打开</span>
          </p>
        </footer>
      </div>
    </div>

    <MemoryDrawer v-if="memoryOpen" @close="memoryOpen = false" />
    <RpsGame v-if="rpsOpen" @close="rpsOpen = false" />
    <BanBanner />
  </div>
</template>

<style scoped>
.smart-page {
  /* 小秋域绿色主题：页面级覆盖主色，出域即恢复全站蓝 */
  --accent: #2fbf9f;
  --accent-hover: #26a888;
  --accent-soft: rgba(47, 191, 159, 0.12);

  /* 对话窄列（基准 ~720px）：滚动区 / 输入区 / 建议行共用同一列宽 */
  --xq-col: min(100%, 720px);

  /* 气泡/步骤卡统一最大宽度（仅布局尺寸，取色全部走全站 token） */
  --xq-bubble-max: min(100%, 640px);

  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  overflow: hidden;
  color: var(--color-text);
  background: var(--color-bg);
}

.smart-page button {
  text-transform: none;
  letter-spacing: normal;
  font-weight: 500;
  font-family: inherit;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

/* 图标装甲：站点全局样式环境下 svg 曾被压缩到极小宽度（来源不明的规则），
   内联级 !important 锁死尺寸，flex: none 防挤压 */
.smart-page button svg,
.smart-page .jump-bottom svg {
  flex: none;
}

.icon-menu svg {
  width: 18px !important;
  height: 18px !important;
}

.top-actions .ghost-btn svg {
  width: 15px !important;
  height: 15px !important;
}

.ghost-btn:last-child svg {
  width: 16px !important;
  height: 16px !important;
}

.icon-btn svg,
.send-btn svg {
  width: 18px !important;
  height: 18px !important;
}

.jump-bottom svg {
  width: 16px !important;
  height: 16px !important;
}

.smart-page :deep(button:focus-visible),
.smart-page :focus-visible,
.smart-page :deep(input:focus-visible),
.smart-page :deep(textarea:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

.page-shell {
  display: flex;
  flex: 1;
  min-height: 0;
}

.side-desktop {
  display: none;
  flex-shrink: 0;
  width: 0;
  overflow: hidden;
  transition: width 0.22s ease;
}

/* 侧栏内容固定宽，开合只动画容器宽度防内容挤压 */
.side-desktop :deep(.conv-sidebar) {
  width: 248px;
  min-width: 248px;
  box-sizing: border-box;
}

.side-desktop--open {
  width: 248px;
}

.chat-column {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.side-mobile-mask {
  position: fixed;
  inset: 0;
  z-index: 2600; /* 高于站点 MobileHeader(2100)/BottomNavbar(2000) */
  display: flex;
  background: rgba(0, 0, 0, 0.45);
}

.side-mobile-panel {
  width: min(280px, 82vw);
  height: 100%;
}

.icon-menu {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin-right: 2px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.icon-menu:hover {
  background: var(--color-hover);
  color: var(--color-text);
}

/* 移动端沉浸返回钮：全站沉浸头统一规格（40px 透明圆钮 + 24px 图标） */
.icon-back {
  display: none;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  margin: 0 0 0 -8px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;

  &:active {
    background: var(--color-hover);
  }
}

.top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 顶栏：毛玻璃底，与全站导航同源 */
.top-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 12px;
  background: var(--color-nav-bg);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.brand-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--color-card);
  box-shadow: var(--color-card-shadow);
}

.brand-copy {
  min-width: 0;
}

.brand-copy h1 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-text);
}

.status {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--color-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.status.live {
  color: var(--accent);
  font-weight: 600;
}

.status.pending {
  color: var(--color-text-muted);
}

/* 顶栏动作：透明胶囊，hover 浅灰底 */
.ghost-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: var(--radius-full);
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.ghost-btn:hover:not(:disabled) {
  color: var(--color-text);
  background: var(--color-hover);
}

.ghost-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 对话区 */
.chat-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}

.chat-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: 16px 12px 16px;
  /* 顶部一团极淡的域色光晕，向下渐隐到页面底色：干净且有品牌感，暗色同源 */
  background: radial-gradient(900px 420px at 50% -8%, rgba(47, 191, 159, 0.08), transparent 65%), var(--color-bg);
  scrollbar-gutter: stable;
}

.chat-inner {
  max-width: var(--xq-col);
  margin: 0 auto;
}

.jump-bottom {
  position: absolute;
  right: 18px;
  bottom: 14px;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  background: var(--color-card);
  color: var(--color-text-secondary);
  cursor: pointer;
  box-shadow: var(--color-card-hover-shadow);
}

.jump-bottom:hover {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
}

.lite-scrollbar::-webkit-scrollbar {
  width: 5px;
}

.lite-scrollbar::-webkit-scrollbar-thumb {
  background: var(--color-scroll-thumb);
  border-radius: var(--radius-full);
}

.alert-bar {
  flex-shrink: 0;
  margin: 0 16px;
  padding: 10px 14px;
  border-radius: var(--radius-lg);
  font-size: 13px;
  color: var(--color-error);
  background: var(--color-error-soft);
}

/* 对话区顶部轻提示条：连接级错误 / 会话失效，可关闭、带行内动作 */
.notice-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 10px 16px 0;
  padding: 8px 8px 8px 14px;
}

.notice-bar__text {
  min-width: 0;
}

.notice-bar__actions {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.notice-bar__action {
  padding: 4px 12px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--color-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.notice-bar__action:hover {
  background: var(--accent-soft);
  color: var(--accent);
}

.notice-bar__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.65;
  transition:
    opacity 0.15s ease,
    background 0.15s ease;
}

.notice-bar__close:hover {
  opacity: 1;
  background: var(--color-error-soft);
}

.notice-bar__close svg {
  width: 14px !important;
  height: 14px !important;
}

/* 开场建议：与全站 chips 同语言的胶囊 */
.sug-row {
  flex-shrink: 0;
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  max-width: var(--xq-col);
  width: 100%;
  margin: 0 auto;
  padding: 8px 16px 4px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  scroll-snap-type: x proximity;
}

.sug-row::-webkit-scrollbar {
  display: none;
}

.sug-chip {
  flex: 0 0 auto;
  max-width: 72vw;
  padding: 9px 15px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 12.5px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  scroll-snap-align: start;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.sug-chip:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

/* 输入区：悬浮胶囊（无底栏、无分割线），圆形发送钮 */
.composer-shell {
  flex-shrink: 0;
  padding: 8px 16px 14px;
}

.composer {
  max-width: var(--xq-col);
  margin: 0 auto;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 8px 8px 8px 16px;
  border-radius: var(--radius-xl);
  background: var(--color-card);
  /* 常态即 1.5px 描边：focus 只换色不加宽，避免布局抖动 */
  border: 1.5px solid var(--color-border);
  box-shadow: var(--color-card-shadow);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

/* focus：主色实感描边 + soft 外环 */
.composer:focus-within {
  border-color: var(--accent);
  box-shadow: var(--color-card-shadow);
}

.composer-input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  max-height: 120px;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 15px;
  line-height: 1.5;
  padding: 10px 0;
}

.composer-input::placeholder {
  color: var(--color-text-muted);
}

/* 容器已承担整体 focus 态，输入框自身任何 focus 形态都不再套内层描边 */
.composer .composer-input:focus,
.composer .composer-input:focus-visible,
.composer .composer-input:focus-within {
  outline: none !important;
}

.composer-input:disabled {
  opacity: 0.6;
}

.composer-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.speech-prefs,
.speech-status {
  max-width: 680px;
  margin: 0 auto 6px;
  color: var(--xq-text-secondary);
  font-size: 12px;
}

.speech-prefs {
  display: flex;
  gap: 6px 12px;
  align-items: center;
  flex-wrap: wrap;
}
.speech-prefs label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.speech-prefs select {
  max-width: 145px;
  color: inherit;
  background: var(--xq-surface-muted);
  border-radius: 6px;
}
.speech-toggle {
  color: var(--xq-text-secondary);
  background: var(--xq-surface-muted);
}
.speech-toggle.on {
  color: white;
  background: var(--xq-accent);
}

.icon-btn,
.send-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-full);
  border: none;
  cursor: pointer;
  transition:
    transform 0.12s ease,
    opacity 0.12s ease,
    background 0.15s ease,
    color 0.15s ease;
}

/* 停止生成：警示红点缀 */
.icon-btn.stop {
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
}

.icon-btn.stop:hover {
  background: var(--color-error-soft);
  color: var(--color-error);
}

/* 发送：主色主按钮 */
.send-btn {
  background: var(--color-primary);
  color: var(--color-button);
}

.send-btn:hover:not(:disabled) {
  transform: scale(1.04);
  background: var(--accent-hover);
}

.send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.composer-hint {
  max-width: var(--xq-col);
  margin: 8px auto 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: 11px;
  color: var(--color-text-muted);
  text-align: center;
}

/* 快捷键提示：键帽 + 说明，分组间距替代分隔符 */
.composer-hint .hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.composer-hint kbd {
  padding: 1px 5px;
  border: 1px solid var(--color-border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
}

.composer-hint .hint i {
  font-style: normal;
  color: var(--color-text-muted);
}

@media (min-width: 769px) {
  .side-desktop {
    display: block;
  }

  .side-mobile-mask {
    display: none;
  }

  .top-bar {
    padding-inline: 24px;
  }

  .chat-scroll {
    padding-inline: 20px;
  }

  .composer-shell {
    padding-inline: 24px;
    padding-bottom: 18px;
  }
}

@media (max-width: 768px) {
  .btn-text {
    display: none;
  }

  .ghost-btn {
    padding: 8px 11px;
  }

  /* 沉浸接管全局顶栏：本头贴住屏幕顶部，补安全区上留白 */
  .top-bar {
    padding-top: calc(10px + env(safe-area-inset-top, 0px));
  }

  .icon-back {
    display: inline-flex;
  }

  /* 触屏无键盘，「Enter 发送 / Shift+Enter 换行」快捷键提示行整体隐藏 */
  .composer-hint {
    display: none;
  }

  /* 移动端动作钮只剩图标，15px 偏小：升到 18px 行内动作档（沿用本文件 !important 装甲） */
  .top-actions .ghost-btn svg {
    width: 18px !important;
    height: 18px !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  .smart-page *,
  .smart-page *::before,
  .smart-page *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }

  .jump-bottom {
    scroll-behavior: auto;
  }
}

/* 空会话欢迎屏（对齐主流 AI 对话产品的首屏问候） */
/* 空会话首屏：问候语 + 输入框 + 建议问题居中 */
.chat-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: min(560px, 62vh);
  padding: 6vh 16px 32px;
}

.chat-hero__greeting {
  display: flex;
  align-items: center;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 800;
    color: var(--color-text);
  }
}

.chat-hero__dot {
  width: 38px;
  height: 38px;
  /* 抽象对话气泡：圆形主体 + 左下小尾巴，呼应「和小秋聊天」 */
  border-radius: 50% 50% 50% 8px;
  background: var(--color-primary);
  box-shadow: 0 4px 18px var(--accent-soft);
}

/* hero 输入框与底部 composer 同一款胶囊：仅宽度撑满窄列 */
.composer--hero {
  width: min(var(--xq-col), 100%);
  margin: 22px 0 0;
}

.chat-hero .composer-hint {
  margin-top: 10px;
}

.chat-hero__sugs {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  width: min(var(--xq-col), 100%);
  margin-top: 30px;
}

/* 建议问题卡：白底描边，hover 泛主题绿 */
.sug-card {
  padding: 10px 16px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  background: var(--color-card);
  color: var(--color-text-secondary);
  font-size: 13.5px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
    color: var(--accent);
    background: var(--accent-soft);
  }
}

/* 暗色：绿主题微调亮度（对话区光晕为半透明主题色，明暗自动适配） */
body.dark-mode .smart-page {
  --accent: #3fd0af;
  --accent-hover: #5adbbe;
}
</style>
