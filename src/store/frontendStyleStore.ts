import { computed, ref, watch } from 'vue'
import { useUserStore } from '@/store/userStore'

export type FrontendStyle = 'minimal' | 'redbook'

const style = ref<FrontendStyle>('minimal')

function storageKey() {
  const { userInfo } = useUserStore()
  return `frontend-style:${userInfo.userID || 'anonymous'}`
}

function load() {
  try {
    style.value = localStorage.getItem(storageKey()) === 'redbook' ? 'redbook' : 'minimal'
  }
  catch {
    style.value = 'minimal'
  }
}

function setStyle(next: FrontendStyle) {
  style.value = next
  try {
    localStorage.setItem(storageKey(), next)
  }
  catch {
    // ignore storage errors
  }
}

watch(() => useUserStore().userInfo.userID, load, { immediate: true })

export function useFrontendStyleStore() {
  return {
    style: computed(() => style.value),
    setStyle,
    reload: load,
  }
}
