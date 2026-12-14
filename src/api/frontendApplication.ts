import { requestFunc } from '@/api/req'

export interface FrontendApplication {
  id: number
  user_id: number
  experience: string
  status: 'pending' | 'approved' | 'rejected'
  reason?: string
  review_note?: string
  reviewed_by?: string
  reviewed_at?: string | null
  created_at?: string
  updated_at?: string
}

async function readData(res: Response | null): Promise<unknown> {
  if (!res)
    return null
  const payload = await res.json().catch(() => null)
  if (!res.ok || payload?.code !== 200)
    throw new Error(typeof payload?.msg === 'string' ? payload.msg : '请求失败')
  return payload?.data
}

export interface FrontendNovaEligibility {
  eligible: boolean
  reason: 'admin' | 'grant' | 'none' | 'anonymous'
  application: FrontendApplication | null
}

export async function getMyFrontendApplication(): Promise<FrontendApplication | null> {
  const res = await requestFunc('/auth/frontend/nova/application', { method: 'GET', headers: {} }, true)
  const data = await readData(res) as { application?: FrontendApplication | null } | null
  return data?.application ?? null
}

export async function getFrontendNovaEligibility(): Promise<FrontendNovaEligibility> {
  const res = await requestFunc('/auth/frontend/nova/eligibility', { method: 'GET', headers: {} }, true)
  const data = await readData(res) as FrontendNovaEligibility | null
  return data || { eligible: false, reason: 'none', application: null }
}

export async function applyFrontendNova(reason: string): Promise<FrontendApplication | null> {
  const res = await requestFunc('/auth/frontend/nova/application', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { reason },
  }, true)
  const data = await readData(res) as { application?: FrontendApplication | null } | null
  return data?.application ?? null
}

export async function cancelFrontendNovaApplication(): Promise<void> {
  const res = await requestFunc('/auth/frontend/nova/application', { method: 'DELETE', headers: {} }, true)
  await readData(res)
}
