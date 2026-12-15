import { ensureAccessToken, requestFunc } from '@/api/req'
import { useUserStore } from '@/store/userStore'
import { getApiBaseURL } from '@/utils/apiBase'

const apiUrl = getApiBaseURL()

export interface VoiceOptionVoice {
  id: number
  name: string
  description?: string
}

export interface VoiceOptions {
  enabled: boolean
  configured: boolean
  /** 音乐合成可切换的开放音色 */
  voices: VoiceOptionVoice[]
  languages: string[]
  /** 朗读 / 小秋对话固定使用的单一音色 */
  default_voice_id: number
  default_voice_name?: string
  text_lang: string
}

export interface SpeechRequest {
  text: string
  voice_id?: number
  text_lang?: string
}

interface Envelope<T> {
  code: number
  msg: string
  data?: T
}

export async function getVoiceOptions(): Promise<VoiceOptions> {
  const res = await requestFunc('/auth/voice/options', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  }, true)
  if (!res)
    throw new Error('无法连接语音服务')
  const body = await res.json() as Envelope<VoiceOptions>
  if (!res.ok || body.code !== 200 || !body.data)
    throw new Error(body.msg || '语音配置读取失败')
  return body.data
}

export async function synthesizeSpeech(body: SpeechRequest, signal?: AbortSignal): Promise<Response> {
  if (!(await ensureAccessToken()))
    throw new Error('请先登录后再使用语音')
  const { token } = useUserStore()
  const res = await fetch(`${apiUrl}/auth/voice/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/vnd.voice-studio.wav-batches',
      'Authorization': `Bearer ${token.value}`,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const text = await res.text()
    let message = text
    try {
      const parsed = JSON.parse(text) as { msg?: string, detail?: string }
      message = parsed.msg || parsed.detail || message
    }
    catch {
      // keep raw text
    }
    throw new Error(message || `语音合成失败（${res.status}）`)
  }
  return res
}

export interface PostSpeechRequest {
  post_id: number
  voice_id?: number
}

export interface PostSpeechResult {
  response: Response
  cacheHit: boolean
}

/** 帖子朗读：服务端按帖子与声音缓存完整 WAV，不在浏览器重复合成。 */
export async function synthesizePostSpeech(body: PostSpeechRequest): Promise<PostSpeechResult> {
  const res = await requestFunc('/auth/voice/post', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'audio/wav',
    },
    body,
  }, true)
  if (!res)
    throw new Error('无法连接语音服务，请稍后重试')
  if (!res.ok) {
    const text = await res.text()
    let message = text
    try {
      const parsed = JSON.parse(text) as { msg?: string, detail?: string }
      message = parsed.msg || parsed.detail || message
    }
    catch {
      // keep raw text
    }
    throw new Error(message || `帖子朗读失败（${res.status}）`)
  }
  return {
    response: res,
    cacheHit: res.headers.get('X-TTS-Cache')?.toUpperCase() === 'HIT',
  }
}

// 所有帖子按钮共享一次选项读取，避免信息流里每张卡片都请求 voices。
// 只缓存「已启用且已配置」的结果并设短 TTL：管理员刚开启语音时不会一直卡在旧的不可用状态。
const POST_VOICE_OPTIONS_TTL = 60_000
let postVoiceOptionsCache: { options: VoiceOptions, at: number } | null = null
let postVoiceOptionsPromise: Promise<VoiceOptions> | null = null

export function getPostVoiceOptions(): Promise<VoiceOptions> {
  if (postVoiceOptionsCache
    && Date.now() - postVoiceOptionsCache.at < POST_VOICE_OPTIONS_TTL
    && postVoiceOptionsCache.options.enabled
    && postVoiceOptionsCache.options.configured) {
    return Promise.resolve(postVoiceOptionsCache.options)
  }
  if (!postVoiceOptionsPromise) {
    postVoiceOptionsPromise = getVoiceOptions()
      .then((options) => {
        postVoiceOptionsCache = options.enabled && options.configured
          ? { options, at: Date.now() }
          : null
        return options
      })
      .finally(() => {
        postVoiceOptionsPromise = null
      })
  }
  return postVoiceOptionsPromise
}

export async function transcribeAudio(file: Blob, language = 'auto', signal?: AbortSignal): Promise<string> {
  if (!(await ensureAccessToken()))
    throw new Error('请先登录后再使用语音输入')
  const form = new FormData()
  form.append('file', file, 'xiaoqiu-input.webm')
  form.append('language', language)
  const { token } = useUserStore()
  const res = await fetch(`${apiUrl}/auth/voice/asr`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.value}` },
    body: form,
    signal,
  })
  const text = await res.text()
  let body: Envelope<{ text: string }>
  try {
    body = JSON.parse(text) as Envelope<{ text: string }>
  }
  catch {
    throw new Error(text || '语音识别失败')
  }
  if (!res.ok || body.code !== 200 || !body.data?.text)
    throw new Error(body.msg || '没有识别到语音内容')
  return body.data.text
}
