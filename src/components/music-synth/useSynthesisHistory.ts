import type { CoverDetail } from '@/api/music/synthesis'
import { ref } from 'vue'

export interface SynthesisHistoryEntry {
  id: number
  title: string
  voiceName: string
  createdAt: string
  publishedMusicId?: number
}

const STORAGE_KEY = 'music-synthesis-history-v1'
const MAX_ENTRIES = 30

function readHistory(): SynthesisHistoryEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as unknown
    if (!Array.isArray(parsed))
      return []
    const seen = new Set<number>()
    return parsed.filter((item): item is SynthesisHistoryEntry => {
      if (!item || typeof item !== 'object')
        return false
      const value = item as Partial<SynthesisHistoryEntry>
      if (!Number.isInteger(value.id) || Number(value.id) <= 0 || seen.has(Number(value.id)))
        return false
      seen.add(Number(value.id))
      return true
    }).map(item => ({
      id: item.id,
      title: String(item.title || '未命名作品'),
      voiceName: String(item.voiceName || ''),
      createdAt: String(item.createdAt || ''),
      ...(Number.isInteger(item.publishedMusicId) && Number(item.publishedMusicId) > 0
        ? { publishedMusicId: Number(item.publishedMusicId) }
        : {}),
    })).slice(0, MAX_ENTRIES)
  }
  catch {
    return []
  }
}

const history = ref<SynthesisHistoryEntry[]>(readHistory())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.value))
  }
  catch {
    // 隐私模式或存储不可用时，仅保留当前会话内的记录。
  }
}

function rememberCover(cover: CoverDetail) {
  if (!Number.isInteger(cover.cover_id) || cover.cover_id <= 0)
    return
  const existing = history.value.find(item => item.id === cover.cover_id)
  const entry: SynthesisHistoryEntry = {
    id: cover.cover_id,
    title: cover.title || '未命名作品',
    voiceName: cover.voice_name || '',
    createdAt: cover.created_at || new Date().toISOString(),
    ...(existing?.publishedMusicId ? { publishedMusicId: existing.publishedMusicId } : {}),
  }
  history.value = [entry, ...history.value.filter(item => item.id !== entry.id)].slice(0, MAX_ENTRIES)
  persist()
}

function forgetCover(coverId: number) {
  history.value = history.value.filter(item => item.id !== coverId)
  persist()
}

function markCoverPublished(coverId: number, musicId: number) {
  if (!Number.isInteger(musicId) || musicId <= 0)
    return
  const entry = history.value.find(item => item.id === coverId)
  if (!entry)
    return
  entry.publishedMusicId = musicId
  persist()
}

export function useSynthesisHistory() {
  return {
    history,
    rememberCover,
    forgetCover,
    markCoverPublished,
  }
}
