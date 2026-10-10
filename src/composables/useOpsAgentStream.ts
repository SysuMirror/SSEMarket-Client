import { ref, shallowRef } from 'vue'
import { opsagentBaseURL } from '@/api/opsagent/baseUrl'
import { OpsAgentRequestError, parseOpsAgentJsonError } from '@/api/opsagent/errors'
import { opsagentAuthHeaders } from '@/api/opsagent/headers'
import { ensureAccessToken } from '@/api/req'
import { beautifyAgentStep, beautifyParams, toolLabelOf } from '@/config/agentToolLabels'

/**
 * 助手气泡状态：
 * - streaming 生成中
 * - done 正常完成
 * - error 预留（当前错误文案统一走 streamError，不再改写气泡）
 * - interrupted 中断收尾（停止生成/连接超时/中途断流/服务端 error 帧），内容可能不完整
 */
export type AssistantStatus = 'streaming' | 'done' | 'error' | 'interrupted'

export interface TimelineUser {
  kind: 'user'
  id: string
  text: string
  time: string
  /**
   * 发送链路状态（可选，历史/预置消息为 undefined）：
   * 请求发出时 pending，响应 ok 置 confirmed，请求失败置 failed。
   * 供视图层做失败重试与保留消息展示。
   */
  status?: 'pending' | 'confirmed' | 'failed'
}

export interface TimelineAssistant {
  kind: 'assistant'
  id: string
  text: string
  time: string
  status: AssistantStatus
  /** 服务端 run_id（final 事件携带），消息赞/踩反馈绑定用 */
  runId?: string
}

/** 子专家中间摘要（SSE 无 round，带【标签】前缀） */
export interface TimelineStep {
  kind: 'step'
  id: string
  label: string
  text: string
  time: string
  /** interrupted：流中断时未完成的步骤，内容不完整，不得当完成展示 */
  status: 'streaming' | 'done' | 'interrupted'
  collapsed: boolean
}

export interface TimelineMeta {
  kind: 'meta'
  id: string
  source: 'rag_context' | 'search_context' | 'ping' | string
  label: string
  detail: string
}

export interface PostDraftPayload {
  type: 'post' | 'product'
  title: string
  content: string
  partition?: string
  tags?: string[]
  price?: number
  is_anonymous?: boolean
  is_private?: boolean
}

export interface TimelinePostDraft {
  kind: 'post_draft'
  id: string
  draft: PostDraftPayload
  status: 'editing' | 'submitting' | 'success' | 'error'
  result?: { post_id?: number, product_id?: number, url?: string }
  error?: string
}

export type TimelineItem = TimelineUser | TimelineAssistant | TimelineStep | TimelineMeta | TimelinePostDraft

/**
 * 一次流式请求的结束原因（内部状态机用）：
 * - completed 正常收尾（final 帧或服务端正常关流）
 * - user_stop 用户主动停止生成
 * - idle_timeout 看门狗判定超时无帧，主动断开
 * - error_frame 服务端下发 error 事件
 * - connection_lost 流已建立后读流异常（网络断开等）
 */
type StreamStopReason = 'completed' | 'user_stop' | 'idle_timeout' | 'error_frame' | 'connection_lost'

/** 流空闲超时：超过该时长未收到任何帧（含 ping）即判定连接失活 */
const STREAM_IDLE_TIMEOUT_MS = 30_000
/** 看门狗轮询间隔 */
const WATCHDOG_TICK_MS = 5_000

const SPECIALIST_PREFIX_RE = /^【[^】]+】/

function formatTime(d: Date) {
  return d.toLocaleTimeString().slice(0, 5)
}

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function normalizeFrame(raw: string) {
  return raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

function parseSSEFrame(frame: string) {
  const lines = normalizeFrame(frame).split('\n')
  let eventName = 'message'
  const dataLines: string[] = []
  for (const line of lines) {
    if (line.startsWith('event:'))
      eventName = line.slice(6).trim()
    else if (line.startsWith('data:'))
      dataLines.push(line.slice(5).trim())
  }
  const rawJson = dataLines.join('\n')
  if (!rawJson)
    return null
  let payload: Record<string, unknown> = {}
  try {
    payload = JSON.parse(rawJson) as Record<string, unknown>
  }
  catch {
    payload = { text: rawJson }
  }
  return { eventName, payload }
}

function num(v: unknown, def = -1): number {
  if (typeof v === 'number' && !Number.isNaN(v))
    return v
  if (typeof v === 'string') {
    const n = Number.parseInt(v, 10)
    return Number.isNaN(n) ? def : n
  }
  return def
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function hasSupervisorRound(payload: Record<string, unknown>): boolean {
  return 'round' in payload && num(payload.round) >= 0
}

function isSpecialistStep(text: string, payload: Record<string, unknown>): boolean {
  if (str(payload.mode) !== 'replace')
    return false
  if (hasSupervisorRound(payload))
    return false
  return SPECIALIST_PREFIX_RE.test(text)
}

function extractStepLabel(text: string): string {
  const m = text.match(/^(【[^】]+】)/)
  return m?.[1] ?? '【专家进展】'
}

function stripStepLabel(text: string): string {
  return text.replace(/^【[^】]+】\n?/, '')
}

export interface SendAgentOptions {
  sessionId: string
  task: string
  onAfterUpdate?: () => void
}

export function useOpsAgentStream() {
  const timeline = shallowRef<TimelineItem[]>([])
  const globalError = ref('')
  /** 连接级错误文案（超时/断流/服务端 error 帧/停止生成），sendAgentMessage 开始时清空 */
  const streamError = ref('')
  const isStreaming = ref(false)
  let abortController: AbortController | null = null

  function bump() {
    timeline.value = [...timeline.value]
  }

  function abort() {
    abortController?.abort()
    abortController = null
  }

  function lastUserIndex(): number {
    for (let i = timeline.value.length - 1; i >= 0; i--) {
      if (timeline.value[i].kind === 'user')
        return i
    }
    return -1
  }

  /** 回写最近一条用户消息的发送状态（pending/confirmed/failed），供视图层重试与保留消息展示 */
  function markLastUserStatus(status: NonNullable<TimelineUser['status']>) {
    const idx = lastUserIndex()
    if (idx < 0)
      return
    const item = timeline.value[idx]
    if (item.kind !== 'user')
      return
    item.status = status
    bump()
  }

  function ensureAssistantTail(): TimelineAssistant {
    const last = timeline.value[timeline.value.length - 1]
    if (last && last.kind === 'assistant' && last.status === 'streaming')
      return last
    const a: TimelineAssistant = {
      kind: 'assistant',
      id: newId('as'),
      text: '',
      time: formatTime(new Date()),
      status: 'streaming',
    }
    timeline.value = [...timeline.value, a]
    return a
  }

  function ensureActiveStep(): TimelineStep {
    const start = lastUserIndex()
    for (let i = timeline.value.length - 1; i > start; i--) {
      const item = timeline.value[i]
      if (item.kind === 'step' && item.status === 'streaming')
        return item
    }
    const step: TimelineStep = {
      kind: 'step',
      id: newId('step'),
      label: '【专家进展】',
      text: '',
      time: formatTime(new Date()),
      status: 'streaming',
      collapsed: false,
    }
    const items = [...timeline.value]
    let insertAt = start + 1
    while (insertAt < items.length && items[insertAt].kind === 'step')
      insertAt++
    items.splice(insertAt, 0, step)
    timeline.value = items
    return step
  }

  /**
   * 收尾所有未完成的 step：
   * - endStatus 'done' 正常完成
   * - endStatus 'interrupted' 中断收尾，未完成步骤一律置 interrupted（不残留 streaming，也不伪装成 done）
   */
  function finalizeActiveSteps(endStatus: 'done' | 'interrupted' = 'done') {
    const start = lastUserIndex()
    timeline.value = timeline.value.map((item, i) => {
      if (i <= start || item.kind !== 'step' || item.status !== 'streaming')
        return item
      return { ...item, status: endStatus, collapsed: true }
    })
  }

  function applyContentV2(payload: Record<string, unknown>, onAfterUpdate?: () => void) {
    const mode = str(payload.mode)
    const text = str(payload.text)

    if (mode === 'final') {
      finalizeActiveSteps()
      const assistant = ensureAssistantTail()
      assistant.text = text
      assistant.status = 'done'
      const runId = str(payload.run_id)
      if (runId)
        assistant.runId = runId
      bump()
      onAfterUpdate?.()
      return
    }

    if (isSpecialistStep(text, payload)) {
      const step = ensureActiveStep()
      const pretty = beautifyAgentStep(stripStepLabel(text))
      if (pretty.known) {
        step.label = pretty.label
        step.text = pretty.text
      }
      else {
        step.label = extractStepLabel(text)
        step.text = stripStepLabel(text)
      }
      step.collapsed = false
      bump()
      onAfterUpdate?.()
      return
    }

    if (hasSupervisorRound(payload) || mode === 'append') {
      finalizeActiveSteps()
      const assistant = ensureAssistantTail()
      if (mode === 'append')
        assistant.text += text
      else
        assistant.text = text
      bump()
      onAfterUpdate?.()
      return
    }

    const assistant = ensureAssistantTail()
    assistant.text = text
    bump()
    onAfterUpdate?.()
  }

  function handleMetaEvent(eventName: string, payload: Record<string, unknown>) {
    if (eventName === 'ping')
      return
    const label = eventName
    let detail = ''
    try {
      detail = JSON.stringify(payload, null, 0).slice(0, 4000)
    }
    catch {
      detail = String(payload)
    }
    const meta: TimelineMeta = {
      kind: 'meta',
      id: newId('meta'),
      source: eventName,
      label,
      detail,
    }
    timeline.value = [...timeline.value, meta]
  }

  /** 工具调用步骤（status 事件）：一次性完成，默认折叠，仅展示"查了什么"。 */
  function pushToolStep(tool: string, args: string) {
    const step: TimelineStep = {
      kind: 'step',
      id: newId('step'),
      label: `【${toolLabelOf(tool)}】`,
      text: beautifyParams(args) || '正在调用工具…',
      time: formatTime(new Date()),
      status: 'done',
      collapsed: true,
    }
    const items = [...timeline.value]
    // 插到最后一个用户消息之后、assistant 气泡之前
    let insertAt = lastUserIndex() + 1
    while (insertAt < items.length && items[insertAt].kind === 'step')
      insertAt++
    items.splice(insertAt, 0, step)
    timeline.value = items
  }

  async function sendAgentMessage(opts: SendAgentOptions) {
    const { sessionId, task, onAfterUpdate } = opts
    globalError.value = ''
    streamError.value = ''
    if (!(await ensureAccessToken())) {
      globalError.value = '请先登录后再发送消息'
      onAfterUpdate?.()
      return
    }
    isStreaming.value = true
    const controller = new AbortController()
    abortController = controller
    let stopReason: StreamStopReason = 'completed'
    // 经由函数读取以绕开 TS 流程收窄：watchdog 闭包内的赋值不参与控制流分析
    function stopReasonIs(reason: StreamStopReason) {
      return stopReason === reason
    }
    /** 是否已收到过任意 SSE 帧（含 ping）：区分首发失败与中途断流 */
    let sawAnyFrame = false
    /** 最近一次收到流数据的时刻，任意帧（含 ping）都会刷新 */
    let lastEventAt = Date.now()

    // 活性看门狗：服务端停发帧但不关流时 reader.read() 会永久挂起，
    // 轮询检查空闲时长，超时主动 abort 让挂起的 read 立刻以 AbortError 失败
    const watchdog = setInterval(() => {
      if (stopReason !== 'completed')
        return
      if (Date.now() - lastEventAt <= STREAM_IDLE_TIMEOUT_MS)
        return
      stopReason = 'idle_timeout'
      controller.abort()
    }, WATCHDOG_TICK_MS)

    markLastUserStatus('pending')

    const body: Record<string, unknown> = {
      session_id: sessionId,
      task,
    }

    try {
      let res: Response | undefined
      try {
        res = await fetch(`${opsagentBaseURL()}/api/v1/agent/task/sse`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...opsagentAuthHeaders(),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        })
      }
      catch (e) {
        // 响应返回前的 abort：可能是用户停止，也可能是看门狗超时（stopReason 已置），都不是要抛给视图层的错误。
        // 两种情况请求都未送达，用户消息置 failed 供视图层重试。
        if (stopReasonIs('idle_timeout')) {
          markLastUserStatus('failed')
        }
        else if (e instanceof DOMException && e.name === 'AbortError') {
          stopReason = 'user_stop'
          markLastUserStatus('failed')
        }
        else {
          throw e
        }
      }

      if (!res)
        return

      if (!res.ok || !res.body) {
        const t = await res.text()
        const p = parseOpsAgentJsonError(t)
        throw new OpsAgentRequestError(res.status, p.msg || `请求失败（${res.status}）`, p.code)
      }

      markLastUserStatus('confirmed')
      lastEventAt = Date.now()

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      // 循环条件兼作 error 帧停止读流的出口：error_frame 置位后不再读取后续帧
      while (stopReasonIs('completed')) {
        // 双保险：read 挂起由看门狗 abort 兜底，这里是轮询间隙刚好醒来时的前置检查
        if (Date.now() - lastEventAt > STREAM_IDLE_TIMEOUT_MS) {
          stopReason = 'idle_timeout'
          controller.abort()
          break
        }
        const { value, done } = await reader.read()
        lastEventAt = Date.now()
        if (done)
          break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split(/\n\n/)
        buffer = parts.pop() || ''
        for (const part of parts) {
          const parsed = parseSSEFrame(part)
          if (!parsed)
            continue
          // 任意帧（含 ping）到达即视为流已建立，刷新活性时钟
          sawAnyFrame = true
          const { eventName, payload } = parsed

          if (eventName === 'ping')
            continue

          if (eventName === 'content' && num(payload.schema_version) === 2) {
            applyContentV2(payload, onAfterUpdate)
            continue
          }

          if (eventName === 'status') {
            pushToolStep(str(payload.tool) || '工具', str(payload.args))
            onAfterUpdate?.()
            continue
          }

          if (eventName === 'error') {
            // 错误与内容解耦：不改写气泡文本与状态，已流出文本原样保留，文案进 streamError，随后停止读流按中断收尾
            streamError.value = str(payload.message) || '对话服务异常'
            stopReason = 'error_frame'
            break
          }

          if (eventName === 'rag_context' || eventName === 'search_context') {
            if (import.meta.env.DEV) {
              handleMetaEvent(eventName, payload)
              onAfterUpdate?.()
            }
            continue
          }

          if (eventName === 'post_draft') {
            const draft: PostDraftPayload = {
              type: payload.type === 'product' ? 'product' : 'post',
              title: str(payload.title),
              content: str(payload.content),
              partition: str(payload.partition) || undefined,
              tags: Array.isArray(payload.tags)
                ? (payload.tags as unknown[]).filter((x): x is string => typeof x === 'string')
                : undefined,
              price: num(payload.price, 0) || undefined,
              is_anonymous: typeof payload.is_anonymous === 'boolean' ? payload.is_anonymous : undefined,
              is_private: typeof payload.is_private === 'boolean' ? payload.is_private : undefined,
            }
            const item: TimelinePostDraft = {
              kind: 'post_draft',
              id: newId('draft'),
              draft,
              status: 'editing',
            }
            timeline.value = [...timeline.value, item]
            bump()
            onAfterUpdate?.()
            continue
          }
        }
      }
    }
    catch (e) {
      if (stopReason === 'idle_timeout') {
        // 看门狗超时触发的 abort：挂起的 read 以 AbortError 到这里，保持超时语义按中断收尾
      }
      else if (e instanceof DOMException && e.name === 'AbortError') {
        // 用户主动停止生成：不是错误，走中断收尾
        stopReason = 'user_stop'
      }
      else if (sawAnyFrame) {
        // 流已建立后的网络异常（中途断流）：不抛给视图层，气泡置 interrupted，半截内容原样保留
        stopReason = 'connection_lost'
      }
      else {
        // 首发失败（未收到任何帧）：维持原有抛错路径，由视图层展示发送失败并回写 failed 状态
        markLastUserStatus('failed')
        throw e
      }
    }
    finally {
      clearInterval(watchdog)
      // 中断收尾：未完成 step 与 streaming 气泡按结束原因落状态，任何路径都不得残留 streaming
      const interrupted = stopReason !== 'completed'
      finalizeActiveSteps(interrupted ? 'interrupted' : 'done')
      const tail = timeline.value[timeline.value.length - 1]
      if (tail && tail.kind === 'assistant' && tail.status === 'streaming') {
        if (interrupted) {
          // 中断气泡保留已流出文本（含半截内容），不再注入占位文案，连接级错误信息统一走 streamError
          tail.status = 'interrupted'
        }
        else {
          if (!tail.text.trim())
            tail.text = '当前没有生成有效回复，请稍后重试。'
          tail.status = 'done'
        }
        bump()
      }
      // 连接级错误文案集中写入（选择：停止生成也写入 streamError，保证无提示位的旧视图至少有可见反馈；新视图可按需屏蔽）
      if (stopReason === 'user_stop')
        streamError.value = '已停止生成'
      else if (stopReason === 'idle_timeout')
        streamError.value = '连接超时，请检查网络后重试'
      else if (stopReason === 'connection_lost')
        streamError.value = '连接中断，回复可能不完整'
      // error_frame 的文案已在事件处理时写入；completed 保持空
      isStreaming.value = false
      abortController = null
      onAfterUpdate?.()
    }
  }

  function pushUserMessage(text: string) {
    const u: TimelineUser = {
      kind: 'user',
      id: newId('u'),
      text,
      time: formatTime(new Date()),
    }
    timeline.value = [...timeline.value, u]
  }

  function resetTimeline() {
    timeline.value = []
    globalError.value = ''
    streamError.value = ''
  }

  function seedWelcomeMessages() {
    const now = formatTime(new Date())
    timeline.value = [
      {
        kind: 'assistant',
        id: 'wel-1',
        text: '我是小秋，论坛的事都能搭把手——查帖子、翻知识库、发帖评论，说一声就办。',
        time: now,
        status: 'done',
      },
    ]
  }

  return {
    timeline,
    globalError,
    streamError,
    isStreaming,
    sendAgentMessage,
    pushUserMessage,
    resetTimeline,
    seedWelcomeMessages,
    abort,
  }
}
