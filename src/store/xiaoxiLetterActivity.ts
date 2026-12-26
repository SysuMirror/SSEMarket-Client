import { computed, onMounted, ref, watch } from 'vue'
import type { LetterActivityConfig } from '@/api/letter/letter'
import { fetchLetterConfig } from '@/api/letter/letter'
import { useUserStore } from '@/store/userStore'

const config = ref<LetterActivityConfig | null>(null)
const loaded = ref(false)
let inflight: Promise<void> | null = null
let boundaryTimer: ReturnType<typeof setTimeout> | undefined
let lastFetchedAt = 0
const CACHE_MS = 30_000

function clearBoundaryTimer() {
  if (boundaryTimer) {
    clearTimeout(boundaryTimer)
    boundaryTimer = undefined
  }
}

function scheduleBoundary(cfg: LetterActivityConfig | null) {
  clearBoundaryTimer()
  if (!cfg)
    return
  const now = Date.now()
  let delay = 0
  if (cfg.phase === 'upcoming' && cfg.startTime)
    delay = new Date(cfg.startTime).getTime() - now + 1000
  else if (cfg.phase === 'active' && cfg.endTime)
    delay = new Date(cfg.endTime).getTime() - now + 1000
  if (delay > 0 && delay <= 2147483647)
    boundaryTimer = setTimeout(() => { void refreshXiaoxiLetterActivity(true) }, Math.max(1000, delay))
}

export async function refreshXiaoxiLetterActivity(force = false): Promise<void> {
  if (!force && loaded.value && Date.now() - lastFetchedAt < CACHE_MS)
    return
  if (inflight)
    return inflight
  const { isLogin } = useUserStore()
  if (!isLogin.value) {
    clearBoundaryTimer()
    config.value = null
    loaded.value = true
    lastFetchedAt = Date.now()
    return
  }
  inflight = (async () => {
    try {
      const cfg = await fetchLetterConfig()
      config.value = cfg
      scheduleBoundary(cfg)
    }
    catch {
      if (force)
        config.value = null
      scheduleBoundary(null)
    }
    finally {
      loaded.value = true
      lastFetchedAt = Date.now()
      inflight = null
    }
  })()
  return inflight
}

/** 活动入口可见性：新增入口只在活动进行中显示；开始前只有搜索能命中活动页。 */
export function useXiaoxiLetterActivity() {
  const { isLogin } = useUserStore()
  const active = computed(() => loaded.value && !!config.value?.active)
  const phase = computed(() => config.value?.phase ?? 'upcoming')

  onMounted(() => { void refreshXiaoxiLetterActivity() })
  watch(isLogin, () => { void refreshXiaoxiLetterActivity(true) })

  return {
    active,
    phase,
    config,
    refresh: refreshXiaoxiLetterActivity,
  }
}
