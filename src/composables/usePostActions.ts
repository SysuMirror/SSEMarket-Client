import type { Post } from '@/types/post'
import { computed } from 'vue'
import { pinPost, unpinPost } from '@/api/browse/getPost'
import { delPost, updatePostPrivacy } from '@/api/editPostAndComment/editPost'
import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import { showMsg } from '@/components/MessageBox'
import { applyPostMutation, usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { isPostOwner } from '@/utils/postOwner'

export type PostAction = 'delete' | 'save' | 'privacy' | 'pin' | 'unpin'

/** Nova / Redbook / 旧卡片共用一套互动语义，避免三处逻辑漂移。 */
export function usePostActions(options: {
  post: () => Post
  onPinChange?: (pinned: boolean) => void
  onDelete?: (post: Post) => void
}) {
  const { userInfo } = useUserStore()
  const { updatePost } = usePostStore()

  const isSelf = computed(() => isPostOwner(options.post(), userInfo))
  const canPinPost = computed(() => isSelf.value)

  function sync(type: 'delete' | 'save' | 'like' | 'privacy', value?: boolean) {
    const post = options.post()
    const synced = type === 'save'
      ? updatePost(post.PostID, type, undefined, value)
      : updatePost(post.PostID, type, value)
    if (!synced && (type === 'like' || type === 'save' || type === 'privacy')) {
      if (type === 'save' && typeof value === 'boolean')
        post.IsSaved = value
      else
        applyPostMutation(post, type, value)
    }
  }

  async function like() {
    const post = options.post()
    try {
      await likePost(post.PostID, userInfo.phone)
      sync('like')
    }
    catch (error) {
      console.error(error)
      showMsg('失败', 'error')
    }
  }

  async function handleUserAction(type: PostAction) {
    const post = options.post()
    switch (type) {
      case 'save': {
        try {
          const { ok, msg, isSaved } = await savePost(post.PostID, userInfo.phone)
          if (!ok) {
            showMsg(msg || '失败了:-(', 'error')
            return
          }
          sync('save', isSaved ?? !post.IsSaved)
        }
        catch (error) {
          console.error(error)
          showMsg('失败了:-(', 'error')
        }
        break
      }
      case 'delete': {
        try {
          await delPost(post.PostID)
          sync('delete')
          options.onDelete?.(post)
        }
        catch (error) {
          console.error(error)
          showMsg('删除失败，请稍后再试', 'error')
        }
        break
      }
      case 'privacy': {
        try {
          const nextPrivate = !post.IsPrivate
          await updatePostPrivacy(post.PostID, userInfo.phone, nextPrivate)
          sync('privacy', nextPrivate)
          showMsg(nextPrivate ? '已设为仅自己可见' : '已公开', 'success')
        }
        catch (error) {
          console.error(error)
          showMsg('设置失败，请稍后再试', 'error')
        }
        break
      }
      case 'pin': {
        try {
          const { ok, msg } = await pinPost(post.PostID)
          if (!ok) {
            showMsg(msg || '置顶失败', 'error')
            return
          }
          post.IsPinned = true
          showMsg('已置顶 1 小时', 'success')
          options.onPinChange?.(true)
        }
        catch (error) {
          console.error(error)
          showMsg('置顶失败，请稍后再试', 'error')
        }
        break
      }
      case 'unpin': {
        try {
          const { ok, msg } = await unpinPost(post.PostID)
          if (!ok) {
            showMsg(msg || '取消置顶失败', 'error')
            return
          }
          post.IsPinned = false
          showMsg('已取消置顶', 'success')
          options.onPinChange?.(false)
        }
        catch (error) {
          console.error(error)
          showMsg('取消置顶失败，请稍后再试', 'error')
        }
        break
      }
    }
  }

  const handleUserActionDebounce = debounceAsync(handleUserAction)
  return { isSelf, canPinPost, like, handleUserAction, handleUserActionDebounce }
}
