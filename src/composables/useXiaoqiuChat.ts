import type {
  BootstrapMessage,
  ConversationSummary,
} from '@/api/opsagent/conversation'
import type { Suggestion } from '@/api/opsagent/suggestions'
import type { TimelineItem } from '@/composables/useOpsAgentStream'
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  deleteConversation,
  fetchConversationBootstrap,
  fetchConversationMessages,
  fetchConversations,
  renameConversation,
} from '@/api/opsagent/conversation'
import { OpsAgentRequestError, shouldRebootstrapAfterTaskError } from '@/api/opsagent/errors'
import { fetchSuggestions, submitMessageFeedback } from '@/api/opsagent/suggestions'
import { uploadDraftImage } from '@/api/post/draft'
import { showMsg } from '@/components/MessageBox'
import { useOpsAgentStream } from '@/composables/useOpsAgentStream'

const DRAFT_KEY = 'xq:draft:v2'
const MAX_ATTACHMENTS = 3
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function newSessionId() {
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function timeText(date = new Date()) {
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

function bootstrapMessagesToTimeline(messages: BootstrapMessage[]): TimelineItem[] {
  const now = timeText()
  const out: TimelineItem[] = []
  for (const message of messages) {
    if (message.role === 'user') {
      out.push({ kind: 'user', id: newId('u'), text: message.content, time: now })
      continue
    }
    if (message.role !== 'assistant')
      continue
    for (const step of message.steps ?? []) {
      out.push({
        kind: 'step',
        id: newId('step'),
        label: step.label,
        text: step.text,
        time: now,
        status: 'done',
        collapsed: true,
      })
    }
    for (const image of message.images ?? []) {
      out.push({
        kind: 'image',
        id: image.id || newId('img'),
        status: image.status,
        percent: image.status === 'done' ? 100 : 0,
        stage: '',
        url: image.url || undefined,
        seed: image.seed ?? undefined,
        error: image.error,
        time: now,
      })
    }
    if (message.content) {
      out.push({
        kind: 'assistant',
        id: newId('as'),
        text: message.content,
        time: now,
        status: 'done',
        reasoning: message.reasoning || undefined,
      })
    }
  }
  return out
}

export function useXiaoqiuChat() {
  const {
    timeline,
    globalError,
    isStreaming,
    streamElapsed,
    sessionId,
    sendAgentMessage,
    pushUserMessage,
    resetTimeline,
    seedWelcomeMessages,
    abort,
  } = useOpsAgentStream('chat')

  const conversations = ref<ConversationSummary[]>([])
  const suggestions = ref<Suggestion[]>([])
  const ratings = ref<Record<string, 1 | -1>>({})
  const draft = ref('')
  const attachUrls = ref<string[]>([])
  const attaching = ref(false)
  const sessionReady = ref(false)
  const loadingConversations = ref(false)
  const currentMode = ref<'chat' | 'image'>('chat')
  const error = ref('')

  try {
    draft.value = sessionStorage.getItem(DRAFT_KEY) || ''
  }
  catch {
    // sessionStorage can be unavailable in privacy contexts.
  }

  const canSend = computed(() =>
    sessionReady.value
    && !isStreaming.value
    && !attaching.value
    && (draft.value.trim().length > 0 || attachUrls.value.length > 0),
  )

  async function refreshConversations() {
    loadingConversations.value = true
    try {
      conversations.value = await fetchConversations(50)
    }
    catch (cause) {
      console.error('[xiaoqiu] load conversations failed', cause)
    }
    finally {
      loadingConversations.value = false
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

  async function runBootstrap(initialId?: string) {
    error.value = ''
    sessionReady.value = false
    try {
      let data
      if (initialId) {
        try {
          data = await fetchConversationBootstrap(initialId)
        }
        catch (cause) {
          if (cause instanceof OpsAgentRequestError && (cause.httpStatus === 404 || cause.httpStatus === 410))
            data = await fetchConversationBootstrap()
          else
            throw cause
        }
      }
      else {
        data = await fetchConversationBootstrap()
      }
      sessionId.value = data.session_id
      currentMode.value = data.mode === 'image' ? 'image' : 'chat'
      const messages = data.messages ?? []
      timeline.value = messages.length ? bootstrapMessagesToTimeline(messages) : []
      if (!timeline.value.length)
        seedWelcomeMessages()
      sessionReady.value = true
      void loadSuggestions()
    }
    catch (cause) {
      console.error('[xiaoqiu] bootstrap failed', cause)
      if (cause instanceof OpsAgentRequestError && cause.httpStatus === 404)
        error.value = '小秋服务暂未连接，请检查部署路由或稍后重试。'
      else
        error.value = cause instanceof Error ? cause.message : '小秋暂时无法连接，请稍后重试。'
    }
  }

  async function startNewChat() {
    if (isStreaming.value) {
      showMsg('小秋正在回复，请先停止或等待完成。')
      return
    }
    try {
      const freshId = newSessionId()
      const data = await fetchConversationBootstrap(freshId)
      sessionId.value = freshId
      currentMode.value = data.mode === 'image' ? 'image' : 'chat'
      resetTimeline()
      ratings.value = {}
      suggestions.value = []
      seedWelcomeMessages()
      sessionReady.value = true
      error.value = ''
      void refreshConversations()
    }
    catch (cause) {
      console.error('[xiaoqiu] new chat failed', cause)
      // 带出具体原因（未登录 / 服务未连接 / 状态码），方便定位，不再只说「请稍后重试」
      const reason = cause instanceof Error && cause.message ? `：${cause.message}` : '，请稍后重试。'
      showMsg(`开启新对话失败${reason}`)
    }
  }

  async function switchTo(id: string) {
    if (id === sessionId.value)
      return
    if (isStreaming.value) {
      showMsg('小秋正在回复，请先停止或等待完成。')
      return
    }
    try {
      const data = await fetchConversationMessages(id)
      sessionId.value = data.session_id
      currentMode.value = data.mode === 'image' ? 'image' : 'chat'
      ratings.value = {}
      suggestions.value = []
      const messages = data.messages ?? []
      timeline.value = messages.length ? bootstrapMessagesToTimeline(messages) : []
      if (!messages.length)
        seedWelcomeMessages()
      error.value = ''
    }
    catch (cause) {
      console.error('[xiaoqiu] switch conversation failed', cause)
      showMsg('加载历史对话失败。')
    }
  }

  async function rename(id: string, title: string) {
    const nextTitle = title.trim()
    if (!nextTitle)
      return
    try {
      await renameConversation(id, nextTitle)
      conversations.value = conversations.value.map(item =>
        item.session_id === id ? { ...item, title: nextTitle } : item)
    }
    catch (cause) {
      console.error('[xiaoqiu] rename failed', cause)
      showMsg('重命名失败，请稍后重试。')
    }
  }

  async function remove(id: string) {
    try {
      await deleteConversation(id)
      conversations.value = conversations.value.filter(item => item.session_id !== id)
      if (id === sessionId.value) {
        showMsg('当前会话已删除，已为你开启新对话。')
        await startNewChat()
      }
    }
    catch (cause) {
      console.error('[xiaoqiu] delete failed', cause)
      showMsg('删除失败，请稍后重试。')
    }
  }

  async function feedback(runId: string, rating: 1 | -1) {
    if (!runId || ratings.value[runId] === rating)
      return
    try {
      await submitMessageFeedback(runId, sessionId.value, rating)
      ratings.value = { ...ratings.value, [runId]: rating }
      showMsg(rating === 1 ? '感谢反馈，对小秋是鼓励。' : '收到，我们会改进小秋的回答质量。')
    }
    catch (cause) {
      console.error('[xiaoqiu] feedback failed', cause)
      showMsg('反馈提交失败，请稍后重试。')
    }
  }

  async function attachImage(file: File) {
    if (!file.type.startsWith('image/')) {
      showMsg('只能上传图片文件')
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      showMsg('图片超过 10MB，压缩一下再试')
      return
    }
    if (attachUrls.value.length >= MAX_ATTACHMENTS) {
      showMsg(`最多附 ${MAX_ATTACHMENTS} 张图片`)
      return
    }
    attaching.value = true
    try {
      const url = await uploadDraftImage(file)
      if (url)
        attachUrls.value = [...attachUrls.value, url]
      else
        showMsg('上传失败，请稍后重试。')
    }
    catch (cause) {
      console.error('[xiaoqiu] upload failed', cause)
      showMsg('上传失败，请稍后重试。')
    }
    finally {
      attaching.value = false
    }
  }

  function removeAttachment(url: string) {
    attachUrls.value = attachUrls.value.filter(item => item !== url)
  }

  function useSuggestion(text: string) {
    if (isStreaming.value || !sessionReady.value)
      return
    draft.value = text
  }

  async function sendMessage(onScroll?: () => void) {
    const text = draft.value.trim()
    const urls = [...attachUrls.value]
    if (!canSend.value)
      return
    const content = text + urls.map(url => `\n参考图：${url}`).join('')
    pushUserMessage(content)
    draft.value = ''
    attachUrls.value = []
    suggestions.value = []
    onScroll?.()
    try {
      await sendAgentMessage({
        sessionId: sessionId.value,
        task: content,
        mode: currentMode.value,
        onMode: mode => (currentMode.value = mode === 'image' ? 'image' : 'chat'),
        onAfterUpdate: onScroll,
      })
      void refreshConversations()
      window.setTimeout(() => void refreshConversations(), 8000)
    }
    catch (cause) {
      console.error('[xiaoqiu] send failed', cause)
      if (cause instanceof OpsAgentRequestError && cause.httpStatus === 410) {
        showMsg('该会话已结束，已为你开启新对话，请重新发送。')
        await startNewChat()
        return
      }
      if (cause instanceof OpsAgentRequestError && shouldRebootstrapAfterTaskError(cause.businessCode, cause.message)) {
        try {
          await runBootstrap()
          showMsg('会话已失效，已重新同步，请再次发送。')
        }
        catch {
          showMsg('会话同步失败，请刷新页面后重试。')
        }
        return
      }
      showMsg('发送失败，请检查网络后重试。')
    }
  }

  function setMode(mode: 'chat' | 'image') {
    currentMode.value = mode
  }

  onBeforeUnmount(() => {
    try {
      if (draft.value)
        sessionStorage.setItem(DRAFT_KEY, draft.value)
      else
        sessionStorage.removeItem(DRAFT_KEY)
    }
    catch {
      // ignore storage errors
    }
  })

  return {
    timeline,
    globalError,
    isStreaming,
    streamElapsed,
    sessionId,
    conversations,
    suggestions,
    ratings,
    draft,
    attachUrls,
    attaching,
    sessionReady,
    loadingConversations,
    currentMode,
    error,
    canSend,
    refreshConversations,
    runBootstrap,
    startNewChat,
    switchTo,
    rename,
    remove,
    feedback,
    attachImage,
    removeAttachment,
    useSuggestion,
    sendMessage,
    setMode,
    abort,
  }
}
