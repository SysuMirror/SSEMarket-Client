import { ref, watch } from 'vue'

const KEY = 'search-history'
const MAX_ITEMS = 10

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr.filter(item => typeof item === 'string' && item.trim()) : []
  }
  catch {
    return []
  }
}

/** 模块级单例：跨页面共享同一份搜索历史 */
const items = ref<string[]>(load())

watch(items, list => localStorage.setItem(KEY, JSON.stringify(list)), { deep: true })

/** 记录一次搜索（去重置顶，最多保留 10 条） */
function addSearchHistory(word: string) {
  const w = word.trim()
  if (!w)
    return
  items.value = [w, ...items.value.filter(item => item !== w)].slice(0, MAX_ITEMS)
}

function removeSearchHistory(word: string) {
  items.value = items.value.filter(item => item !== word)
}

function clearSearchHistory() {
  items.value = []
}

export function useSearchHistory() {
  return {
    items,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
  }
}
