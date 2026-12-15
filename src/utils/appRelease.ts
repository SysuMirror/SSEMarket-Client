import type { AppPlatform } from '@/utils/appPlatform'

/** 某个平台的安装包信息（与后端 `/api/app/releases/latest` 的 platforms.<平台> 一致）。 */
export interface AppReleasePlatform {
  version: string
  build: number
  url: string
  fileName: string
  size: number
  sha256?: string
  publishedAt?: string
}

/** 最新一次 App 发布：展示信息 + 各平台安装包。 */
export interface AppRelease {
  version: string
  publishedAt: string
  notes: string[]
  mandatory: boolean
  platforms: Partial<Record<AppPlatform, AppReleasePlatform>>
}

const KNOWN_PLATFORMS: AppPlatform[] = ['android', 'harmony', 'ios', 'windows', 'macos', 'linux']

/** 下载列表的展示顺序。 */
export const APP_RELEASE_PLATFORM_ORDER: AppPlatform[] = ['android', 'windows', 'linux', 'harmony', 'ios', 'macos']

export const APP_PLATFORM_LABELS: Partial<Record<AppPlatform, string>> = {
  android: 'Android',
  harmony: '鸿蒙',
  ios: 'iOS',
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
}

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** 清洗接口返回：丢掉未知平台与地址非法的安装包；一个平台都不剩时视为未发布。 */
export function normalizeAppRelease(raw: unknown): AppRelease | null {
  if (!raw || typeof raw !== 'object')
    return null
  const d = raw as Record<string, unknown>
  const platforms: AppRelease['platforms'] = {}
  if (d.platforms && typeof d.platforms === 'object') {
    for (const [key, value] of Object.entries(d.platforms as Record<string, unknown>)) {
      if (!KNOWN_PLATFORMS.includes(key as AppPlatform))
        continue
      const p = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
      const url = str(p.url)
      if (!/^https?:\/\//i.test(url))
        continue
      platforms[key as AppPlatform] = {
        version: str(p.version),
        build: num(p.build),
        url,
        fileName: str(p.fileName),
        size: num(p.size),
        sha256: str(p.sha256) || undefined,
        publishedAt: str(p.publishedAt) || undefined,
      }
    }
  }
  if (Object.keys(platforms).length === 0)
    return null
  return {
    version: str(d.version),
    publishedAt: str(d.publishedAt),
    notes: Array.isArray(d.notes) ? d.notes.filter((n): n is string => typeof n === 'string' && n.length > 0) : [],
    mandatory: d.mandatory === true,
    platforms,
  }
}

/** 安装包大小展示：不足 1MB 用 KB，其余保留一位小数的 MB。 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0)
    return ''
  if (bytes < 1024 * 1024)
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
