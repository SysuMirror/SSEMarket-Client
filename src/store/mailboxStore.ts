import { ref } from 'vue'
import { fetchMailboxInbox } from '@/api/mailbox/mailbox'
import { useUserStore } from '@/store/userStore'

const unread = ref(0)

export function setMailboxUnread(count: number) {
  unread.value = Math.max(0, Math.trunc(count) || 0)
}

export async function refreshMailboxUnread() {
  const { isLogin } = useUserStore()
  if (!isLogin.value) {
    unread.value = 0
    return
  }
  try {
    const letters = await fetchMailboxInbox()
    unread.value = letters.filter(letter => !letter.isRead).length
  }
  catch {
    // 网络异常时保留上次未读数，避免角标闪烁归零。
  }
}

export function useMailboxStore() {
  return {
    mailboxUnreadNum: unread,
    setMailboxUnread,
    refreshMailboxUnread,
  }
}
