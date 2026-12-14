import type { FeatureFlag } from '@/api/admin/types'
import { computed, ref } from 'vue'
import { getPublicFeatures } from '@/api/features'

const features = ref<FeatureFlag[]>([])
const enabled = ref<Record<string, boolean>>({})
const loaded = ref(false)
const loading = ref(false)
let refreshPromise: Promise<void> | null = null

async function runRefresh(): Promise<void> {
  loading.value = true
  try {
    const result = await getPublicFeatures()
    features.value = result.features
    enabled.value = result.enabled
    loaded.value = true
  }
  catch {
    // 保留上一次成功结果；首次失败时维持全部关闭的安全默认值。
  }
  finally {
    loading.value = false
  }
}

/** 未知/未加载的功能一律关闭，避免灰度功能在权限落地前误暴露。 */
function isEnabled(key: string): boolean {
  return enabled.value[key] === true
}

/** 已加载过则直接复用（布局层与入口都会调用，避免同一次进入重复请求）；force 用于手动刷新。 */
function refresh(force = false): Promise<void> {
  if (loaded.value && !force) {
    return Promise.resolve()
  }
  if (!refreshPromise) {
    refreshPromise = runRefresh().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

export function useFeatureFlagStore() {
  return {
    features: computed(() => features.value),
    enabled: computed(() => enabled.value),
    loaded: computed(() => loaded.value),
    loading: computed(() => loading.value),
    isEnabled,
    refresh,
  }
}
