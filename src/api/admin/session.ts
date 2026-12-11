import type { AdminProfile } from './types'

const TOKEN_KEY = 'sse_admin_token'
const ADMIN_KEY = 'sse_admin_profile'
export const ADMIN_UNAUTHORIZED_EVENT = 'sse:admin-unauthorized'

export function readAdminToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  }
  catch {
    return ''
  }
}

export function readStoredAdmin(): AdminProfile | null {
  try {
    const raw = localStorage.getItem(ADMIN_KEY)
    if (!raw)
      return null
    return JSON.parse(raw) as AdminProfile
  }
  catch {
    return null
  }
}

export function persistAdminSession(token: string, admin: AdminProfile) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
  }
  catch {
    // 隐私模式或存储配额不足时，仍保留当前内存会话。
  }
}

export function persistAdminProfile(admin: AdminProfile) {
  try {
    localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
  }
  catch {
    // ignore persistence errors
  }
}

export function clearPersistedAdminSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(ADMIN_KEY)
  }
  catch {
    // ignore persistence errors
  }
}

export function notifyAdminUnauthorized() {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT))
}
