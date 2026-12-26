import { useUserStore } from '@/store/userStore'
import { requestFunc } from '../req'

const apiUrl = import.meta.env.VITE_API_BASE_URL

export type LetterRecipient = 'counselor' | 'dean' | 'teacher'
export type LetterStatus = 'pending_review' | 'approved' | 'rejected'

/** 本次活动信件的特殊封面（构建后位于环境 base 下，发送时传绝对地址存库）。 */
export function xiaoxiLetterCoverURL(): string {
  return new URL(`${import.meta.env.BASE_URL}letters/xiaoxi-letter-cover.png`, window.location.origin).href
}

export interface XiaoxiLetterItem {
  id: number
  recipientType: LetterRecipient
  content: string
  images: string[]
  coverUrl?: string
  anonymous: boolean
  wishWall: boolean
  badgeCode: string
  status: LetterStatus
  verdict: string
  reason: string
  notice?: string
  reply: string
  createdAt: string
  deliveredAt?: string
  repliedAt?: string
}

export interface XiaoxiLetterWallItem {
  id: number
  recipientType: LetterRecipient
  content: string
  reply?: string
  images: string[]
  displayName: string
  anonymous: boolean
  createdAt: string
}

export interface XiaoxiLetterSender {
  userID: number
  name: string
  email: string
  phone: string
  identity: string
}

export interface XiaoxiLetterInboxItem extends XiaoxiLetterItem {
  sender: XiaoxiLetterSender
}

export interface SendLetterPayload {
  recipientType: LetterRecipient
  content: string
  images: string[]
  coverUrl?: string
  anonymous: boolean
  wishWall: boolean
  badgeCode: string
}

export interface SendLetterResult {
  letter: XiaoxiLetterItem
  moderation: { verdict: string, reason: string, source: string }
  status: LetterStatus
  badgeAwarded?: boolean
  notice?: string
  message?: string
  error?: string
}

export interface LetterActivityConfig {
  active: boolean
  phase: 'upcoming' | 'active' | 'ended'
  startTime?: string
  endTime?: string
  canReview: boolean
  boxes: LetterRecipient[]
}

async function parseJson(res: Response | null) {
  if (!res)
    return null
  try {
    return await res.json()
  }
  catch {
    return null
  }
}

/** 上传信件图片，复用主站图床接口 /api/auth/uploadPhotos。 */
export async function uploadLetterImage(file: File): Promise<string | null> {
  const token = useUserStore().token.value
  if (!token)
    return null
  const formData = new FormData()
  formData.append('file', file, file.name)
  try {
    const res = await fetch(`${apiUrl}/auth/uploadPhotos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
    if (!res.ok)
      return null
    const data = await res.json() as { fileURL?: string }
    return data.fileURL || null
  }
  catch {
    return null
  }
}

export async function sendXiaoxiLetter(payload: SendLetterPayload): Promise<SendLetterResult | null> {
  const res = await requestFunc('/auth/xiaoxi-letter/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  }, true)
  const data = await parseJson(res)
  if (!data || data.code !== 200)
    return data ? ({ error: data.msg || '寄信失败，请稍后重试' } as SendLetterResult) : null
  return { ...data.data, message: data.msg }
}

export async function fetchLetterConfig(): Promise<LetterActivityConfig | null> {
  const res = await requestFunc('/auth/xiaoxi-letter/config', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  }, true)
  const data = await parseJson(res)
  if (!data || data.code !== 200)
    return null
  const d = data.data || {}
  return {
    active: !!d.active,
    phase: d.phase || 'active',
    startTime: d.startTime,
    endTime: d.endTime,
    canReview: !!d.canReview,
    boxes: Array.isArray(d.boxes) ? d.boxes : [],
  }
}

export async function fetchMyLetters(): Promise<XiaoxiLetterItem[]> {
  const res = await requestFunc('/auth/xiaoxi-letter/mine', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  }, true)
  const data = await parseJson(res)
  return Array.isArray(data?.data?.letters) ? data.data.letters : []
}

export async function fetchLetterWall(): Promise<XiaoxiLetterWallItem[]> {
  try {
    const res = await fetch(`${apiUrl}/xiaoxi-letter/wall`, { cache: 'no-store' })
    const data = await res.json()
    return Array.isArray(data?.data?.letters) ? data.data.letters : []
  }
  catch {
    return []
  }
}

export async function fetchLetterInbox(box: string, status: 'delivered' | 'pending_review'): Promise<XiaoxiLetterInboxItem[]> {
  const res = await requestFunc('/auth/xiaoxi-letter/inbox', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    query: { box, status },
  }, true)
  const data = await parseJson(res)
  return Array.isArray(data?.data?.letters) ? data.data.letters : []
}

export async function reviewXiaoxiLetter(letterID: number, action: 'approve' | 'reject', reason = '') {
  const res = await requestFunc('/auth/xiaoxi-letter/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { letterID, action, reason },
  }, true)
  return parseJson(res)
}

export async function replyXiaoxiLetter(letterID: number, content: string) {
  const res = await requestFunc('/auth/xiaoxi-letter/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { letterID, content },
  }, true)
  return parseJson(res)
}
