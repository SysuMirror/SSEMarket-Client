import { ensureAccessToken } from '@/api/req'
import { useUserStore } from '@/store/userStore'
import { getApiBaseURL } from '@/utils/apiBase'

export interface CommentStreamEvent {
  postID: number
  kind: string
  id: number
  pcommentID?: number
}

export interface CommentStreamHandlers {
  /** 服务端 SSE 握手完成（收到 ready 事件）时触发，可用于重置重连退避。 */
  onOpen?: () => void
  /** 帖子有新评论/楼中楼（含小秋回帖）时触发，只作为刷新信号。 */
  onComment?: (event: CommentStreamEvent) => void
}

/**
 * 订阅帖子评论 SSE。用 fetch + ReadableStream 而不是 EventSource，避免把 JWT 放到 URL query。
 * 断开时抛错，由调用方负责退避重连；signal abort 时不抛业务错误。
 */
export async function streamPostComments(
  postID: number,
  handlers: CommentStreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  await ensureAccessToken()
  const { token } = useUserStore()
  const accessToken = token.value
  if (!accessToken)
    throw new Error('not logged in')

  const res = await fetch(`${getApiBaseURL()}/auth/commentStream?postID=${postID}`, {
    method: 'GET',
    headers: {
      Accept: 'text/event-stream',
      Authorization: `Bearer ${accessToken}`,
    },
    signal,
  })
  if (!res.ok || !res.body)
    throw new Error(`comment stream failed: ${res.status}`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (!signal.aborted) {
    const { done, value } = await reader.read()
    if (done)
      break
    buffer += decoder.decode(value, { stream: true })
    let sep = buffer.indexOf('\n\n')
    while (sep >= 0) {
      const block = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      let event = 'message'
      let data = ''
      for (const line of block.split('\n')) {
        if (line.startsWith('event:'))
          event = line.slice(6).trim()
        else if (line.startsWith('data:'))
          data += line.slice(5).trim()
      }
      if (event === 'ready') {
        handlers.onOpen?.()
      }
      else if (event === 'comment' && data) {
        try {
          handlers.onComment?.(JSON.parse(data) as CommentStreamEvent)
        }
        catch {
          // 畸形事件忽略，不打断订阅
        }
      }
      sep = buffer.indexOf('\n\n')
    }
  }
  if (!signal.aborted)
    throw new Error('comment stream closed')
}
