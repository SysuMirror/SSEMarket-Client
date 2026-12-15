import type { AppRelease } from '@/utils/appRelease'
import { normalizeAppRelease } from '@/utils/appRelease'
import { requestFunc } from './req'

const CACHE_TTL = 60_000

let cache: { at: number, release: AppRelease } | null = null

/**
 * 最新 App 安装包发布信息（后端读服务器 manifest）。
 * 未发布或接口不可用返回 null，调用方回退到构建期的 VITE_APP_DOWNLOAD_* 地址。
 * 只缓存成功结果：接口恢复后下一次点击就能拿到最新版本。
 */
export async function fetchLatestAppRelease(): Promise<AppRelease | null> {
  if (cache && Date.now() - cache.at < CACHE_TTL)
    return cache.release
  try {
    const res = await requestFunc('/app/releases/latest', { method: 'GET', headers: {} }, false)
    if (!res?.ok)
      return null
    const json = await res.json()
    const release = normalizeAppRelease(json?.data)
    if (release)
      cache = { at: Date.now(), release }
    return release
  }
  catch {
    return null
  }
}
