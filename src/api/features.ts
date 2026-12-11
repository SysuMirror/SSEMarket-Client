import type { FeatureFlagList } from '@/api/admin/types'
import { getApiBaseURL } from '@/utils/apiBase'

const apiUrl = getApiBaseURL()

/** 公开功能开关：不携带用户或管理台令牌。 */
export async function getPublicFeatures(): Promise<FeatureFlagList> {
  const response = await fetch(`${apiUrl}/features`, {
    method: 'GET',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload?.code !== 200)
    throw new Error(typeof payload?.msg === 'string' ? payload.msg : '功能开关加载失败')
  const data = payload?.data ?? payload
  return {
    features: Array.isArray(data?.features) ? data.features : [],
    enabled: data?.enabled && typeof data.enabled === 'object' ? data.enabled : {},
  }
}
