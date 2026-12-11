import { computed, ref } from 'vue'
import { getUserExperiences } from '@/api/experiences'
import { useUserStore } from '@/store/userStore'

const experiences = ref<string[]>([])
const globalEnabled = ref(false)
const loaded = ref(false)
const loading = ref(false)
const forceOld = ref(false)
const CACHE_TTL = 60 * 1000
let refreshPromise: Promise<void> | null = null

function cacheKey() {
  const { userInfo } = useUserStore()
  return `nova-experience-cache:v1:${userInfo.userID || 'anonymous'}`
}

function readForceOld() {
  try {
    forceOld.value = sessionStorage.getItem('nova-force-old') === '1'
  }
  catch {
    forceOld.value = false
  }
}

function readCache(): { experiences: string[], global_enabled: boolean, at: number } | null {
  try {
    const raw = sessionStorage.getItem(cacheKey())
    if (!raw)
      return null
    const cached = JSON.parse(raw) as { experiences?: unknown, global_enabled?: unknown, at?: unknown }
    if (!Array.isArray(cached.experiences) || typeof cached.at !== 'number' || Date.now() - cached.at > CACHE_TTL)
      return null
    return {
      experiences: cached.experiences.filter((item): item is string => typeof item === 'string'),
      global_enabled: cached.global_enabled === true,
      at: cached.at,
    }
  }
  catch {
    return null
  }
}

function writeCache() {
  try {
    sessionStorage.setItem(cacheKey(), JSON.stringify({
      experiences: experiences.value,
      global_enabled: globalEnabled.value,
      at: Date.now(),
    }))
  }
  catch {
    // ignore storage errors
  }
}

async function runRefresh(force: boolean): Promise<void> {
  loading.value = true
  try {
    if (!force) {
      const cached = readCache()
      if (cached) {
        experiences.value = cached.experiences
        globalEnabled.value = cached.global_enabled
        loaded.value = true
        return
      }
    }
    const result = await getUserExperiences()
    if (!result)
      return
    experiences.value = result.experiences
    globalEnabled.value = result.global_enabled
    loaded.value = true
    writeCache()
  }
  catch {
    // 权限查询失败时不开放体验，也不阻塞首屏。
  }
  finally {
    loading.value = false
  }
}

/** 权限未确认或全局关闭时默认不开放任何体验。 */
function hasExperience(key: string): boolean {
  return globalEnabled.value && experiences.value.includes(key)
}

function refresh(force = false): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = runRefresh(force).finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

function useOldExperience() {
  forceOld.value = true
  try {
    sessionStorage.setItem('nova-force-old', '1')
  }
  catch {
    // ignore storage errors
  }
}

function useNovaExperience() {
  forceOld.value = false
  try {
    sessionStorage.removeItem('nova-force-old')
  }
  catch {
    // ignore storage errors
  }
}

readForceOld()

export function useExperienceStore() {
  return {
    experiences: computed(() => experiences.value),
    globalEnabled: computed(() => globalEnabled.value),
    loaded: computed(() => loaded.value),
    loading: computed(() => loading.value),
    forceOld: computed(() => forceOld.value),
    hasExperience,
    refresh,
    useOldExperience,
    useNovaExperience,
  }
}
