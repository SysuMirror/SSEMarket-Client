/**
 * 纯文字帖封面的「一句话概括」（≤10 字）。
 *
 * 小红书式卡片里，纯文字帖原先把正文前 40 多个字直接铺在封面上，又长又乱。
 * 这里调用小秋的同步对话接口（POST /api/v1/agent/task）把正文压成 10 个字以内，
 * 结果按「帖子 ID + 正文指纹」缓存 30 天；接口不可用时调用方退回本地短句，不阻塞渲染。
 *
 * 成本控制：每次进入信息流最多概括 6 条、串行执行、只送正文前 240 字；
 * 所有概括共用同一个会话 ID（localStorage 记住），不会每次刷信息流都新建会话。
 */
import { reactive } from 'vue'
import { opsagentBaseURL } from '@/api/opsagent/baseUrl'
import { opsagentAuthHeaders } from '@/api/opsagent/headers'
import { ensureAccessToken } from '@/api/req'

const CACHE_KEY = 'nova-cover-summary-v1'
const SESSION_KEY = 'nova-cover-summary-session'
const MAX_LEN = 10
const MAX_PER_LOAD = 6
const TTL = 30 * 24 * 60 * 60 * 1000
const MAX_INPUT = 240

interface CacheEntry { t: string, at: number }

const summaries = reactive<Record<number, string>>({})
const pending = new Set<number>()
let cache: Record<string, CacheEntry> = {}
let loaded = false
let budget = 0
let chain: Promise<unknown> = Promise.resolve()

function loadCache() {
  if (loaded)
    return
  loaded = true
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Record<string, CacheEntry>
    if (raw && typeof raw === 'object')
      cache = raw
  }
  catch {
    cache = {}
  }
}

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  }
  catch {
    // 存不下就算了，下次重新概括
  }
}

function fingerprint(text: string): string {
  let hash = 0x811C9DC5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x010193)
  }
  return (hash >>> 0).toString(36)
}

/** 模型输出清洗：只留第一行，去掉引号 / 标点，超过 10 个字截断 */
function clean(raw: string): string {
  const first = raw.split('\n').map(line => line.trim()).find(Boolean) || ''
  return first
    .replace(/^[\s"'“”‘’「」【】[\]()（）:：\-—•*]+/, '')
    .replace(/[\s"'“”‘’「」【】[\]()（）:：。.!！?？,，、;；\-—•*]+$/, '')
    .replace(/[。.!！?？,，、;；:：]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LEN)
}

function sessionId(): string {
  try {
    const saved = localStorage.getItem(SESSION_KEY)
    if (saved)
      return saved
    const fresh = `cover-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    localStorage.setItem(SESSION_KEY, fresh)
    return fresh
  }
  catch {
    return `cover-${Date.now().toString(36)}`
  }
}

async function run(postId: number, key: string, text: string) {
  try {
    if (!(await ensureAccessToken()))
      return
    const base = opsagentBaseURL()
    const headers = { ...opsagentAuthHeaders(), 'Content-Type': 'application/json', 'Accept': 'application/json' }
    const session = sessionId()
    // 先绑定会话（不存在则新建），再发任务
    await fetch(`${base}/api/v1/agent/conversation/bootstrap`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ session_id: session }),
    })
    const res = await fetch(`${base}/api/v1/agent/task`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        task: `请用不超过${MAX_LEN}个汉字概括下面这段帖子的主题。只输出概括本身，不要标点、引号或解释，也不要调用任何工具。\n\n${text}`,
        session_id: session,
      }),
    })
    if (!res.ok)
      return
    const body = await res.json().catch(() => null)
    const summary = clean(String(body?.data?.answer ?? ''))
    if (summary) {
      summaries[postId] = summary
      cache[key] = { t: summary, at: Date.now() }
      saveCache()
    }
  }
  catch {
    // 接口不可用：保持本地短句兜底
  }
  finally {
    pending.delete(postId)
  }
}

/** 已拿到的概括（没有则空串，调用方用本地短句兜底） */
export function coverSummaryFor(postId: number): string {
  return summaries[postId] || ''
}

/** 信息流重新加载（切 tab / 刷新）时重置本次额度 */
export function resetCoverSummaryBudget() {
  budget = 0
}

/** 为一条纯文字帖申请概括；命中缓存直接回填，超出额度或太短的正文直接跳过 */
export function requestCoverSummary(postId: number, content: string) {
  loadCache()
  if (summaries[postId] || pending.has(postId))
    return
  const text = content.replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT)
  if (text.length < 12)
    return
  const key = `${postId}:${fingerprint(text)}`
  const hit = cache[key]
  if (hit && Date.now() - hit.at < TTL) {
    summaries[postId] = hit.t
    return
  }
  if (budget >= MAX_PER_LOAD)
    return
  budget += 1
  pending.add(postId)
  chain = chain.then(() => run(postId, key, text)).catch(() => {})
}
