import { requestFunc } from '@/api/req'

export interface UserExperiences {
  experiences: string[]
  global_enabled: boolean
}

/** 当前普通用户的体验权限；只走用户请求层，与管理台 JWT 无关。 */
export async function getUserExperiences(): Promise<UserExperiences | null> {
  const response = await requestFunc('/auth/experiences', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  }, true)
  if (!response)
    return null
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload?.code !== 200)
    return null
  const data = payload?.data ?? payload
  return {
    experiences: Array.isArray(data?.experiences) ? data.experiences : [],
    global_enabled: data?.global_enabled === true,
  }
}
