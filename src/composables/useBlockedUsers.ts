/**
 * 屏蔽用户（仅本机生效）。
 *
 * 后端目前没有屏蔽接口，这里在前端维护一份「已屏蔽的用户」名单（localStorage）：
 * 被屏蔽用户发的帖子不再出现在信息流里，个人主页与设置页可以取消屏蔽。
 * 换浏览器 / 清空站点数据后名单会丢，对方也不会知道自己被屏蔽。
 */
import { computed, ref } from 'vue'

const STORAGE_KEY = 'nova-blocked-users-v1'

export interface BlockedUser { id: number, name: string, at: number }

function load(): BlockedUser[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as unknown
    if (!Array.isArray(raw))
      return []
    return raw
      .map(item => ({ id: Number((item as BlockedUser)?.id), name: String((item as BlockedUser)?.name || ''), at: Number((item as BlockedUser)?.at) || 0 }))
      .filter(item => Number.isFinite(item.id) && item.id > 0)
  }
  catch {
    return []
  }
}

const blocked = ref<BlockedUser[]>(load())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blocked.value))
  }
  catch {
    // 存不下就只在本次会话内生效
  }
}

export function useBlockedUsers() {
  const blockedIds = computed(() => new Set(blocked.value.map(item => item.id)))

  function isBlocked(userId: number | string | null | undefined): boolean {
    const id = Number(userId)
    return Number.isFinite(id) && id > 0 && blockedIds.value.has(id)
  }

  function blockUser(userId: number, name = '') {
    const id = Number(userId)
    if (!Number.isFinite(id) || id <= 0 || isBlocked(id))
      return
    blocked.value = [{ id, name, at: Date.now() }, ...blocked.value]
    persist()
  }

  function unblockUser(userId: number) {
    const id = Number(userId)
    if (!isBlocked(id))
      return
    blocked.value = blocked.value.filter(item => item.id !== id)
    persist()
  }

  return { blocked, blockedIds, isBlocked, blockUser, unblockUser }
}
