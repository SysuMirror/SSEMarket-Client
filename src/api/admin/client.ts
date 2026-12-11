import { getApiBaseURL } from '@/utils/apiBase'
import {
  clearPersistedAdminSession,
  notifyAdminUnauthorized,
  readAdminToken,
} from './session'

export class AdminApiError extends Error {
  readonly status: number
  readonly code: number | null
  readonly payload: unknown

  constructor(message: string, status: number, code: number | null = null, payload: unknown = null) {
    super(message)
    this.name = 'AdminApiError'
    this.status = status
    this.code = code
    this.payload = payload
  }
}

interface AdminRequestOptions {
  /** 默认携带管理台 JWT；SSO 登录/探测/登出不需要。 */
  auth?: boolean
  /** 兼容旧举报接口直接返回数组，以及旧操作接口的空响应。 */
  allowRawArray?: boolean
  allowEmpty?: boolean
  query?: Record<string, string | number | boolean | undefined>
  timeoutMs?: number
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'msg' in payload) {
    const msg = (payload as { msg?: unknown }).msg
    if (typeof msg === 'string' && msg.trim())
      return msg
  }
  return fallback
}

/**
 * 管理台专用请求层。
 *
 *  deliberately 不复用 requestFunc：普通站点的请求层会自动刷新用户 token、
 * 探测用户 SSO，甚至在 401 时跳转用户登录页。管理台 JWT 与用户会话完全隔离。
 */
export async function adminRequest<T>(
  path: string,
  init: RequestInit = {},
  options: AdminRequestOptions = {},
): Promise<T> {
  const apiBase = getApiBaseURL()
  const query = options.query
  const queryString = query
    ? new URLSearchParams(
        Object.entries(query)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [key, String(value)]),
      ).toString()
    : ''
  const url = `${apiBase}${path}${queryString ? `?${queryString}` : ''}`
  const headers = new Headers(init.headers)
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type'))
    headers.set('Content-Type', 'application/json')

  if (options.auth !== false) {
    const token = readAdminToken()
    if (token)
      headers.set('Authorization', `Bearer ${token}`)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000)
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
      signal: controller.signal,
    })
  }
  catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      throw new AdminApiError('请求超时，请稍后重试', 0)
    throw new AdminApiError('网络请求失败，请检查连接后重试', 0)
  }
  finally {
    clearTimeout(timeout)
  }

  const text = await response.text()
  let payload: unknown = null
  if (text.trim()) {
    try {
      payload = JSON.parse(text)
    }
    catch {
      payload = null
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearPersistedAdminSession()
      notifyAdminUnauthorized()
    }
    throw new AdminApiError(
      errorMessage(payload, `请求失败（${response.status}）`),
      response.status,
      payload && typeof payload === 'object' && 'code' in payload
        ? Number((payload as { code?: unknown }).code)
        : null,
      payload,
    )
  }

  if (options.allowRawArray && Array.isArray(payload))
    return payload as T

  if (options.allowEmpty && !text.trim())
    return undefined as T

  const code = payload && typeof payload === 'object' && 'code' in payload
    ? Number((payload as { code?: unknown }).code)
    : null
  if (code !== 200) {
    if (code === 401) {
      clearPersistedAdminSession()
      notifyAdminUnauthorized()
    }
    throw new AdminApiError(errorMessage(payload, '请求失败'), response.status, code, payload)
  }

  return (payload && typeof payload === 'object' && 'data' in payload
    ? (payload as { data: unknown }).data
    : payload) as T
}
