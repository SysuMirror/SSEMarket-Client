import { requestFunc } from '../req'

export interface MailboxUser {
  userID: number
  name: string
  email: string
  avatarURL: string
}

export interface NormalMail {
  id: number
  senderID: number
  recipientID: number
  subject: string
  content: string
  images: string[]
  isRead: boolean
  createdAt: string
  readAt?: string
  sender: MailboxUser
  recipient: MailboxUser
}

export interface NormalMailSendPayload {
  recipientID: number
  subject: string
  content: string
  images: string[]
}

export interface NormalMailBulkSendPayload {
  recipientIDs?: number[]
  allUsers?: boolean
  subject: string
  content: string
  images: string[]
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

export async function fetchMailboxInbox(): Promise<NormalMail[]> {
  const res = await requestFunc('/auth/mailbox/inbox', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  }, true)
  const data = await parseJson(res)
  return Array.isArray(data?.data?.letters) ? data.data.letters : []
}

export async function fetchMailboxSent(): Promise<NormalMail[]> {
  const res = await requestFunc('/auth/mailbox/sent', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  }, true)
  const data = await parseJson(res)
  return Array.isArray(data?.data?.letters) ? data.data.letters : []
}

export async function sendNormalMail(payload: NormalMailSendPayload): Promise<{ ok: boolean, id?: number, message: string }> {
  const res = await requestFunc('/auth/mailbox/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  }, true)
  const data = await parseJson(res)
  if (!data || data.code !== 200)
    return { ok: false, message: data?.msg || '寄信失败，请稍后重试' }
  return { ok: true, id: data.data?.id, message: data.msg || '信件已寄出' }
}

export async function sendNormalMailBulk(payload: NormalMailBulkSendPayload): Promise<{ ok: boolean, count?: number, message: string }> {
  const res = await requestFunc('/auth/mailbox/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  }, true)
  const data = await parseJson(res)
  if (!data || data.code !== 200)
    return { ok: false, message: data?.msg || '批量寄信失败，请稍后重试' }
  return { ok: true, count: Number(data.data?.count) || 0, message: data.msg || '信件已批量寄出' }
}

export async function replyNormalMail(letterID: number, content: string): Promise<{ ok: boolean, id?: number, message: string }> {
  const res = await requestFunc('/auth/mailbox/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { letterID, content },
  }, true)
  const data = await parseJson(res)
  if (!data || data.code !== 200)
    return { ok: false, message: data?.msg || '回信失败' }
  return { ok: true, id: data.data?.id, message: data.msg || '回信已发送' }
}

export async function markNormalMailRead(letterID: number): Promise<void> {
  await requestFunc('/auth/mailbox/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { letterID },
  }, true)
}
