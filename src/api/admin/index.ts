import type {
  AdminCDKey,
  AdminDashboard,
  AdminFeedbackList,
  AdminMemberList,
  AdminPostDetail,
  AdminPostList,
  AdminProfile,
  AdminSession,
  AdminSue,
  AdminUserList,
  AdminVoiceConfig,
  AdminVoiceTestResult,
  AdminXiaoqiuLLMConfig,
  AdminXiaoqiuLLMUpdate,
  AuditLogList,
  ExperienceGrant,
  ExperienceGrantList,
  FeatureFlag,
  FeatureFlagList,
  FrontendApplicationList,
  MutedUserList,
} from './types'
import { requestFunc } from '@/api/req'
import { AdminApiError, adminRequest } from './client'

export * from './client'
export * from './types'

export async function adminLogin(email: string, password: string) {
  // 密码加密工具依赖 crypto-js：只在真正走密码登录时才加载，不进首屏 chunk
  const { setPassword } = await import('@/api/LoginAndRegister/utils')
  return adminRequest<AdminSession>('/auth/admin/sso/login', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim(),
      password: setPassword(password, '16bit secret key'),
    }),
  }, { auth: false })
}

export function adminSsoTry() {
  return adminRequest<AdminSession>('/auth/admin/sso/try', {
    method: 'POST',
    body: JSON.stringify({}),
  }, { auth: false, timeoutMs: 12000 })
}

export async function exchangeAdminSession(): Promise<AdminSession> {
  const response = await requestFunc('/auth/admin/from-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {},
  }, true)
  if (!response)
    throw new AdminApiError('无法连接管理台', 0)
  const payload = await response.json().catch(() => null) as { code?: number, data?: AdminSession, msg?: string } | null
  if (!response.ok || payload?.code !== 200 || !payload.data)
    throw new AdminApiError(payload?.msg || '当前账号无法进入管理台', response.status, payload?.code ?? null, payload)
  return payload.data
}

export function adminLogout() {
  return adminRequest<unknown>('/auth/admin/sso/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  }, { auth: false, allowEmpty: true, timeoutMs: 5000 })
}

export function getAdminInfo() {
  return adminRequest<{ admin: AdminProfile }>('/auth/admininfo', { method: 'GET' })
}

export function getAdminDashboard() {
  return adminRequest<AdminDashboard>('/auth/admin/dashboard', { method: 'GET' })
}

export function getAdminFeatures() {
  return adminRequest<FeatureFlagList>('/auth/admin/features', { method: 'GET' })
}

export function createAdminFeature(feature: FeatureFlag) {
  return adminRequest<unknown>('/auth/admin/features', {
    method: 'POST',
    body: JSON.stringify(feature),
  })
}

export function updateAdminFeature(key: string, patch: Partial<Omit<FeatureFlag, 'key'>>) {
  return adminRequest<unknown>(`/auth/admin/features/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function deleteAdminFeature(key: string) {
  return adminRequest<unknown>(`/auth/admin/features/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  }, { allowEmpty: true })
}

export function getAdminExperienceGrants() {
  return adminRequest<ExperienceGrantList>('/auth/admin/experiences', { method: 'GET' })
}

export function upsertAdminExperience(grant: Pick<ExperienceGrant, 'user_id' | 'experience' | 'enabled' | 'note'>) {
  return adminRequest<unknown>('/auth/admin/experiences', {
    method: 'POST',
    body: JSON.stringify(grant),
  })
}

export function deleteAdminExperience(id: number) {
  return adminRequest<unknown>(`/auth/admin/experiences/${id}`, {
    method: 'DELETE',
  }, { allowEmpty: true })
}

export function getAdminFrontendApplications(params: { status?: string, page?: number, size?: number } = {}) {
  return adminRequest<FrontendApplicationList>('/auth/admin/frontend/applications', {
    method: 'GET',
  }, { query: params })
}

export function reviewAdminFrontendApplication(id: number, input: { status: 'approved' | 'rejected', note?: string }) {
  return adminRequest<unknown>(`/auth/admin/frontend/applications/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { allowEmpty: true })
}

export function getAdminAuditLogs(page = 1, size = 20) {
  return adminRequest<AuditLogList>('/auth/admin/audit-logs', {
    method: 'GET',
  }, { query: { page, size } })
}

export function getAdminVoiceConfig() {
  return adminRequest<AdminVoiceConfig>('/auth/admin/voice', { method: 'GET' })
}

export function updateAdminVoiceConfig(patch: {
  api_key?: string
  clear_api_key?: boolean
  enabled?: boolean
  base_url?: string
  voice_id?: number
  text_lang?: string
  allowed_voice_ids?: number[]
}) {
  return adminRequest<AdminVoiceConfig>('/auth/admin/voice', {
    method: 'PUT',
    body: JSON.stringify(patch),
  })
}

export function testAdminVoiceConnection(input: { api_key?: string, base_url?: string }) {
  return adminRequest<AdminVoiceTestResult>('/auth/admin/voice/test', {
    method: 'POST',
    body: JSON.stringify(input),
  }, { timeoutMs: 30000 })
}

export function getAdminXiaoqiuLLMConfig() {
  return adminRequest<AdminXiaoqiuLLMConfig>('/auth/admin/xiaoqiu/llm', { method: 'GET' })
}

export function updateAdminXiaoqiuLLMConfig(config: AdminXiaoqiuLLMUpdate) {
  return adminRequest<AdminXiaoqiuLLMConfig>('/auth/admin/xiaoqiu/llm', {
    method: 'PUT',
    body: JSON.stringify(config),
  }, { timeoutMs: 30000 })
}

export function getAdminMembers() {
  return adminRequest<AdminMemberList>('/auth/admin/members', { method: 'GET' })
}

export function addAdminMember(email: string, name: string) {
  return adminRequest<unknown>('/auth/admin/members', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), name: name.trim() }),
  })
}

export function setAdminMemberActive(id: number, isActive: boolean) {
  return adminRequest<unknown>(`/auth/admin/members/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive }),
  })
}

export function deleteAdminMember(id: number) {
  return adminRequest<unknown>(`/auth/admin/members/${id}`, {
    method: 'DELETE',
  }, { allowEmpty: true })
}

export function searchAdminUsers(filters: { name?: string, phone?: string, idPass?: number }) {
  return adminRequest<AdminUserList>('/auth/showUsers', {
    method: 'POST',
    body: JSON.stringify({
      Name: filters.name?.trim() || '',
      Phone: filters.phone?.trim() || '',
      IdPass: filters.idPass ?? -1,
    }),
  })
}

export function getMutedUsers() {
  return adminRequest<MutedUserList>('/auth/admin/muted', { method: 'GET' })
}

export function muteAdminUser(name: string, days: number, reason: string) {
  return adminRequest<unknown>('/auth/muteUser', {
    method: 'POST',
    body: JSON.stringify({ UserID: 0, Name: name, Days: days, Reason: reason, Release: false }),
  })
}

export function releaseAdminUser(name: string) {
  return adminRequest<unknown>('/auth/release', {
    method: 'POST',
    body: JSON.stringify({ UserID: 0, Name: name, Days: 0, Reason: '', Release: true }),
  })
}

export function browseAdminPosts(filters: {
  page: number
  size: number
  keyword?: string
  partition?: string
  userId?: number
  postId?: number
}) {
  return adminRequest<AdminPostList>('/auth/adminBrowse', {
    method: 'POST',
    body: JSON.stringify({
      page: filters.page,
      size: filters.size,
      keyword: filters.keyword?.trim() || '',
      partition: filters.partition?.trim() || '',
      user_id: filters.userId || 0,
      post_id: filters.postId || 0,
    }),
  })
}

export function getAdminPostDetail(postId: number) {
  return adminRequest<AdminPostDetail>('/auth/admin/getPostDetail', {
    method: 'POST',
    body: JSON.stringify({ PostID: postId, UserID: 0, Days: 0 }),
  })
}

export function deleteAdminPost(postId: number) {
  return adminRequest<unknown>('/auth/adminDeletePost', {
    method: 'POST',
    body: JSON.stringify({ PostID: postId, UserID: 0, Days: 0 }),
  })
}

export function pinAdminPost(postId: number) {
  return adminRequest<unknown>('/auth/markHQPost', {
    method: 'POST',
    body: JSON.stringify({ PostID: postId, UserID: 0, Days: 0 }),
  })
}

export function unpinAdminPost(postId: number) {
  return adminRequest<unknown>('/auth/removeHQPost', {
    method: 'POST',
    body: JSON.stringify({ PostID: postId, UserID: 0, Days: 0 }),
  })
}

export function getAdminSues() {
  return adminRequest<AdminSue[]>('/auth/getSues', { method: 'GET' }, { allowRawArray: true })
}

export function markSueNoViolation(id: number) {
  return adminRequest<unknown>('/auth/noViolation', {
    method: 'POST',
    body: JSON.stringify({ SueID: id }),
  }, { allowEmpty: true })
}

export function markSueViolation(id: number) {
  return adminRequest<unknown>('/auth/violation', {
    method: 'POST',
    body: JSON.stringify({ SueID: id }),
  }, { allowEmpty: true })
}

export function getAdminFeedback() {
  return adminRequest<AdminFeedbackList>('/auth/admin/feedback', { method: 'GET' })
}

export function markAdminFeedback(id: number, status: 'ok' | 'wait') {
  return adminRequest<unknown>(`/auth/admin/feedback/${id}`, {
    method: 'POST',
  }, { query: { status }, allowEmpty: true })
}

function normalizeCDKey(raw: Record<string, unknown>): AdminCDKey {
  return {
    id: Number(raw.cdkeyID ?? raw.CDKeyID ?? raw.id ?? 0),
    content: String(raw.content ?? raw.Content ?? ''),
    used: Boolean(raw.used ?? raw.Used),
    created_time: String(raw.createdtime ?? raw.CreatedTime ?? raw.created_time ?? ''),
    used_time: String(raw.usedtime ?? raw.UsedTime ?? raw.used_time ?? ''),
  }
}

export async function getAdminKeys(used?: boolean) {
  const result = await adminRequest<{ keys: Record<string, unknown>[] }>('/auth/admin/keys', {
    method: 'GET',
  }, { query: { used: used === undefined ? '' : used ? '1' : '0' } })
  return { keys: (result.keys || []).map(normalizeCDKey) }
}

export async function createAdminKey(key: string) {
  try {
    return await adminRequest<unknown>('/auth/admin/keys', {
      method: 'POST',
      body: JSON.stringify({ Key: key.trim() }),
    })
  }
  catch (error) {
    // 当前线上版本仍使用 /auth/addKey；保留新契约的同时兼容旧路由。
    if (error instanceof AdminApiError && (error.status === 404 || error.code === 404)) {
      return adminRequest<unknown>('/auth/addKey', {
        method: 'POST',
        body: JSON.stringify({ Key: key.trim() }),
      })
    }
    throw error
  }
}

export function batchCreateAdminKeys(num: number) {
  return adminRequest<unknown>('/auth/admin/keys/batch', {
    method: 'POST',
    body: JSON.stringify({ Num: num }),
  })
}
