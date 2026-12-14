export interface AdminProfile {
  id: number
  account: string
  email: string
  name: string
  sso_sub?: string
  is_active: boolean
  created_at?: string
  last_login_at?: string
}

export interface AdminSession {
  token: string
  admin: AdminProfile
}

export interface FeatureFlag {
  key: string
  name: string
  description: string
  enabled: boolean
}

export interface FeatureFlagList {
  features: FeatureFlag[]
  enabled: Record<string, boolean>
}

export interface ExperienceGrant {
  id: number
  user_id: number
  user_name?: string
  user_email?: string
  experience: string
  enabled: boolean
  note?: string
  created_at?: string
  updated_at?: string
}

export interface ExperienceGrantList {
  grants: ExperienceGrant[]
}

export interface FrontendApplication {
  id: number
  user_id: number
  user_name?: string
  user_email?: string
  experience: string
  status: 'pending' | 'approved' | 'rejected'
  reason?: string
  review_note?: string
  reviewed_by?: string
  reviewed_at?: string | null
  created_at?: string
  updated_at?: string
}

export interface FrontendApplicationList {
  applications: FrontendApplication[]
  total: number
  page: number
  size: number
}

export interface AuditLog {
  id: number | string
  admin_id?: number | string
  admin_name?: string
  admin_email?: string
  action?: string
  target_type?: string
  target_id?: number | string
  detail?: unknown
  ip?: string
  created_at?: string
  [key: string]: unknown
}

export interface AuditLogList {
  logs: AuditLog[]
  total: number
  page: number
  size: number
}

export interface AdminDashboard {
  users: number
  posts: number
  keys_unused: number
  feedback_wait: number
  sues: number
  features_total: number
  features_enabled: number
  nova_grants: number
  audit_recent: number
  [key: string]: number
}

export interface AdminUser {
  name: string
  phone: string
  email: string
  punishnum?: number
  num?: number
  IDpass?: boolean | number
  ban?: boolean
}

export interface AdminUserList {
  data: AdminUser[]
}

export interface MutedUser {
  userID: number
  name: string
  email: string
  phone: string
  banend: string
  punishnum: number
}

export interface MutedUserList {
  users: MutedUser[]
}

export interface AdminPostSummary {
  postID: number
  userID: number
  title: string
  partition: string
  comment_num: number
  like_num: number
  browse_num: number
  heat: number
  post_time: string
  tag: string
  is_private: boolean
  is_anonymous: boolean
  is_pinned: boolean
  excerpt: string
}

export interface AdminPostList {
  posts: AdminPostSummary[]
  total: number
  page: number
  size: number
}

export interface AdminPostAuthor {
  userID: number
  name: string
  email: string
  phone: string
}

export interface AdminPostDetail {
  post: AdminPostSummary & { content: string }
  author: AdminPostAuthor
}

export interface AdminSue {
  SueID: number
  Targettype: string
  Targettitle: string
  Targetdetail: string
  Reason: string
  Time: string
}

export interface AdminFeedback {
  FeedbackID: number
  Ftext: string
  Attachment?: string
  Time: string
  Status: string
}

export interface AdminFeedbackList {
  feedbacks: AdminFeedback[]
}

export interface AdminCDKey {
  id: number
  content: string
  used: boolean
  created_time?: string
  used_time?: string
}

export interface AdminCDKeyList {
  keys: AdminCDKey[]
}

export interface AdminMemberList {
  admins: AdminProfile[]
}

export interface AdminVoiceOption {
  id: number
  name: string
  description?: string
}

export interface AdminVoiceConfig {
  enabled: boolean
  configured: boolean
  base_url: string
  voice_id: number
  text_lang: string
  allowed_voice_ids?: number[]
  available_voices?: AdminVoiceOption[]
  updated_at?: string
}

export interface AdminVoiceTestResult {
  ok: boolean
  message: string
  username?: string
  infer_ready?: boolean
  quota?: unknown
}

export interface AdminXiaoqiuEndpoint {
  name: string
  base_url: string
  model: string
  api_key_env: string
  api_key?: string
  has_api_key: boolean
  extra_body?: Record<string, unknown>
}

export interface AdminXiaoqiuLLMConfig {
  llm: {
    endpoints: AdminXiaoqiuEndpoint[]
    request_timeout_seconds: number
    retry_attempts: number
    breaker_failure_threshold: number
    breaker_cooldown_seconds: number
  }
  chain: Array<{ name: string, model: string, breaker: string }>
  breakers: Record<string, string>
  source: string
}

export interface AdminXiaoqiuLLMUpdate {
  llm: {
    endpoints: Array<Omit<AdminXiaoqiuEndpoint, 'has_api_key'>>
    request_timeout_seconds: number
    retry_attempts: number
    breaker_failure_threshold: number
    breaker_cooldown_seconds: number
  }
}
