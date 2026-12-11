import type { MusicSummary } from './uploadMusic'
import { requestFunc } from '../req'

export interface SynthesisVoice {
  id: number
  name: string
  description?: string
}

export interface SynthesisVoiceOptions {
  enabled: boolean
  configured: boolean
  voices: SynthesisVoice[]
  default_voice_id: number
  text_lang: string
  languages?: string[]
}

export interface SynthesisSong {
  id: number
  title: string
  duration: number
  separated: boolean
}

export type SynthesisMode = 'whole' | 'segments'

export interface SynthesisParams {
  /** 音高偏移，单位：半音。 */
  pitch?: number
  pitch_all?: number
  engine?: string
}

export interface CreateCoverInput {
  song_id: number
  voice_id?: number
  run_id?: number
  synthesis?: SynthesisMode
  params?: SynthesisParams
}

export interface CoverDetail {
  cover_id: number
  job_id?: number | string
  title?: string
  voice_name?: string
  duration?: number
  status: string
  progress?: number
  message?: string
  ready?: boolean
  audio_url?: string | null
  created_at?: string
  /** 可选扩展字段：若后端返回已发布的平台音乐信息，可直接展示。 */
  music_id?: number
  published?: boolean
}

export type CreateCoverResponse = CoverDetail
export type PublishedMusicResult = MusicSummary | { music_id: number, title: string }

interface ApiEnvelope<T> {
  code?: number
  msg?: string
  message?: string
  detail?: unknown
  data?: T
}

const DEFAULT_RETRYABLE_STATUSES = [202, 409, 429, 500, 502, 503, 504]

/** 带 HTTP 状态与可重试标记的合成接口错误。 */
export class SynthesisApiError extends Error {
  readonly status: number
  readonly retryable: boolean

  constructor(message: string, status = 0, retryable = false) {
    super(message)
    this.name = 'SynthesisApiError'
    this.status = status
    this.retryable = retryable
  }
}

function isRetryableStatus(status: number, retryableStatuses: number[]): boolean {
  return status === 0 || retryableStatuses.includes(status)
}

function fallbackMessage(status: number): string {
  if (status === 0)
    return '网络连接失败，请稍后重试'
  if (status === 401)
    return '登录已过期，请重新登录'
  if (status === 403)
    return '当前账号没有使用该功能的权限'
  if (status === 404)
    return '请求的音乐或作品不存在'
  if (status === 409)
    return '作品尚未就绪，请稍后重试'
  if (status === 429)
    return '请求过于频繁，请稍后重试'
  if (status === 503)
    return '语音服务暂时不可用，请稍后重试'
  if (status >= 500)
    return '服务暂时异常，请稍后重试'
  return '请求失败，请稍后重试'
}

function responseMessage(body: ApiEnvelope<unknown> | null, status: number): string {
  if (typeof body?.msg === 'string' && body.msg.trim())
    return body.msg.trim()
  if (typeof body?.message === 'string' && body.message.trim())
    return body.message.trim()
  if (typeof body?.detail === 'string' && body.detail.trim())
    return body.detail.trim()
  return fallbackMessage(status)
}

function parseEnvelope(text: string): ApiEnvelope<unknown> | null {
  if (!text.trim())
    return null
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null
    return parsed as ApiEnvelope<unknown>
  }
  catch {
    return null
  }
}

async function readResponseText(response: Response): Promise<string> {
  try {
    return await response.text()
  }
  catch {
    return ''
  }
}

async function requestJson<T>(
  path: string,
  init: RequestObjectInit,
  options: {
    acceptedStatuses?: number[]
    retryableStatuses?: number[]
    /** Voice Studio 代理端点当前直接透传上游 JSON，兼容无 code 的原始响应。 */
    allowRaw?: boolean
  } = {},
): Promise<T> {
  const acceptedStatuses = options.acceptedStatuses ?? [200]
  const retryableStatuses = options.retryableStatuses ?? DEFAULT_RETRYABLE_STATUSES

  let result: Response | null
  try {
    result = await requestFunc(path, init, true)
  }
  catch {
    throw new SynthesisApiError('网络连接失败，请稍后重试', 0, true)
  }
  if (!result)
    throw new SynthesisApiError('无法连接语音服务，请稍后重试', 0, true)
  const response: Response = result

  const text = await readResponseText(response)
  const body = parseEnvelope(text)
  const httpAccepted = response.ok || acceptedStatuses.includes(response.status)

  if (httpAccepted && body?.code === 200 && body.data !== undefined && body.data !== null)
    return body.data as T
  if (httpAccepted && options.allowRaw && body && body.code === undefined)
    return body as T

  const message = body ? responseMessage(body, response.status) : fallbackMessage(response.status)
  throw new SynthesisApiError(
    message,
    response.status,
    isRetryableStatus(response.status, retryableStatuses),
  )
}

interface RequestObjectInit {
  method: 'GET' | 'POST'
  headers: Record<string, string>
  body?: object
}

export async function getSynthesisVoiceOptions(): Promise<SynthesisVoiceOptions> {
  return requestJson<SynthesisVoiceOptions>('/auth/voice/options', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
}

export async function getSynthesisSongs(): Promise<SynthesisSong[]> {
  const data = await requestJson<{ songs: SynthesisSong[] }>('/auth/voice/songs', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  }, {
    allowRaw: true,
  })
  return Array.isArray(data.songs) ? data.songs : []
}

export async function createCover(input: CreateCoverInput): Promise<CreateCoverResponse> {
  const data = await requestJson<CreateCoverResponse>('/auth/voice/covers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: input,
  }, {
    acceptedStatuses: [200, 202],
    allowRaw: true,
  })

  if (!Number.isInteger(data.cover_id) || data.cover_id <= 0)
    throw new SynthesisApiError('服务端未返回有效的作品 ID', 200, false)

  return data
}

export async function getCover(coverId: number): Promise<CoverDetail> {
  return requestJson<CoverDetail>(`/auth/voice/covers/${encodeURIComponent(String(coverId))}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  }, {
    acceptedStatuses: [200, 202],
    allowRaw: true,
  })
}

function isJsonContentType(contentType: string): boolean {
  const normalized = contentType.split(';')[0].trim().toLowerCase()
  return normalized === 'application/json' || normalized.endsWith('+json')
}

/** 音频接口需要 Bearer 头，无法直接把 URL 交给 <audio>，因此先取 Blob。 */
export async function getCoverAudio(coverId: number): Promise<Blob> {
  let result: Response | null
  try {
    result = await requestFunc(`/auth/voice/covers/${encodeURIComponent(String(coverId))}/audio`, {
      method: 'GET',
      headers: { Accept: 'audio/*' },
    }, true)
  }
  catch {
    throw new SynthesisApiError('音频下载失败，请检查网络后重试', 0, true)
  }
  if (!result)
    throw new SynthesisApiError('无法连接语音服务，请稍后重试', 0, true)
  const response: Response = result

  const contentType = response.headers.get('Content-Type') || ''
  if (response.ok && !isJsonContentType(contentType)) {
    try {
      const blob = await response.blob()
      if (blob.size > 0)
        return blob
    }
    catch {
      // 走统一错误路径。
    }
    throw new SynthesisApiError('音频内容为空，请稍后重试', response.status, true)
  }

  const text = await readResponseText(response)
  const body = parseEnvelope(text)
  throw new SynthesisApiError(
    body ? responseMessage(body, response.status) : fallbackMessage(response.status),
    response.status,
    isRetryableStatus(response.status, DEFAULT_RETRYABLE_STATUSES),
  )
}

export async function publishCover(input: { cover_id: number, title?: string }): Promise<PublishedMusicResult> {
  const data = await requestJson<MusicSummary | { music: MusicSummary } | { music_id: number, title: string }>('/auth/music/publish', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: {
      cover_id: input.cover_id,
      ...(input.title?.trim() ? { title: input.title.trim() } : {}),
    },
  }, {
    retryableStatuses: [429, 500, 502, 503, 504],
  })

  if ('music' in data)
    return data.music
  return data
}
