import { reactive, ref } from 'vue'
import { getPosts } from '@/api/browse/getPost'
import { hideSnackbar } from '@/utils/snackbar'
import { useUserStore } from './userStore'

// 新帖子通知状态
const newPostsNotification = reactive({
  isVisible: false,
  newPostIds: [] as number[],
  updatedAt: 0,
})

// 缓存的首页帖子ID列表（最新20个）
const cachedHomePostIds = ref<number[]>([])

// 上次已知的正常帖总数与最新帖 ID：轮询先用 limit=1 的轻量探测比对，
// 没变化就不拉整页（每分钟省掉约 19 条帖子的传输）。
let lastKnownTotal: number | null = null
let lastKnownTopId: number | null = null

// 轮询定时器
let pollingTimer: ReturnType<typeof setInterval> | null = null
// 挂载后的首次基线建立（延后几秒，避开页面自身的关键请求）
let initialTimer: ReturnType<typeof setTimeout> | null = null

// 是否正在轮询新帖子
const isPollingNewPosts = ref(false)

// 「为你推荐」开启后不再提醒新帖：推荐流本身会自动把内容轮换上来。
// recommendationModeOn 来自设置接口；recommendationFeedActive 来自首页实际返回的 feedMode，
// 两者任一成立都暂停轮询并清掉已有提醒。
const recommendationModeOn = ref(false)
const recommendationFeedActive = ref(false)

function shouldSuppressNewPosts(): boolean {
  return recommendationModeOn.value || recommendationFeedActive.value
}

function clearNotification(): void {
  newPostsNotification.isVisible = false
  newPostsNotification.newPostIds.splice(0, newPostsNotification.newPostIds.length)
  newPostsNotification.updatedAt = 0
  cachedHomePostIds.value = []
  lastKnownTotal = null
  lastKnownTopId = null
  hideSnackbar('new-posts-notification')
}

// 获取首页头部帖子ID列表（limit 条）+ 正常帖总数
async function fetchHomeHead(limit: number): Promise<{ ids: number[], total: number } | null> {
  const { userInfo } = useUserStore()
  if (!userInfo.phone)
    return null
  try {
    const res = await getPosts({
      limit,
      offset: 0,
      partition: '主页',
      searchsort: 'home',
      searchinfo: '',
      userTelephone: userInfo.phone,
      tag: '',
    })
    const ids = res.posts.map(post => post.PostID)
    return ids.length ? { ids, total: res.total } : null
  }
  catch (error) {
    console.error('获取首页帖子ID失败:', error)
    return null
  }
}

/**
 * 首页首屏加载完成后直接播种基线：首页本来就要请求这份数据，
 * 复用它可以让轮询不必在挂载时再拉一遍同样的帖子。
 * 只接受「最新」时间序的正常帖列表（非置顶），与轮询口径一致。
 */
function seedHomePosts(ids: number[], total: number): void {
  if (shouldSuppressNewPosts() || !ids.length || cachedHomePostIds.value.length)
    return
  cachedHomePostIds.value = ids.slice(0, 20)
  lastKnownTotal = total
  lastKnownTopId = ids[0]
}

// 检查新帖子
async function checkNewPosts(): Promise<void> {
  if (shouldSuppressNewPosts()) {
    clearNotification()
    return
  }
  // 标签页在后台时不轮询，回到前台后由下一次定时器补上
  if (isPollingNewPosts.value || (typeof document !== 'undefined' && document.hidden))
    return
  isPollingNewPosts.value = true
  try {
    if (cachedHomePostIds.value.length === 0) {
      // 没有可借用的首页结果：拉一次完整头部建立基线（只缓存，不提示）
      const head = await fetchHomeHead(20)
      if (shouldSuppressNewPosts()) {
        clearNotification()
        return
      }
      if (!head)
        return
      cachedHomePostIds.value = head.ids.slice(0, 20)
      lastKnownTotal = head.total
      lastKnownTopId = head.ids[0]
      return
    }
    // 轻量探测：只取 1 条 + 总数。总数与最新帖 ID 都没变就结束。
    const probe = await fetchHomeHead(1)
    if (shouldSuppressNewPosts()) {
      clearNotification()
      return
    }
    if (!probe)
      return
    if (probe.total === lastKnownTotal && probe.ids[0] === lastKnownTopId)
      return
    const head = await fetchHomeHead(20)
    if (shouldSuppressNewPosts()) {
      clearNotification()
      return
    }
    if (!head)
      return
    lastKnownTotal = head.total
    lastKnownTopId = head.ids[0]
    // 找出新帖子ID
    const newPostIds = head.ids.filter(id => !cachedHomePostIds.value.includes(id))
    if (newPostIds.length > 0) {
      // 有新帖子，更新通知状态
      newPostsNotification.newPostIds.push(...newPostIds)
      newPostsNotification.isVisible = true
      newPostsNotification.updatedAt = Date.now()
      // 更新缓存（保持最新20个）
      cachedHomePostIds.value = head.ids.slice(0, 20)
    }
  }
  catch (error) {
    console.error('检查新帖子失败:', error)
  }
  finally {
    isPollingNewPosts.value = false
  }
}

// 开始轮询
function startPolling(): void {
  if (shouldSuppressNewPosts()) {
    stopPolling()
    clearNotification()
    return
  }
  if (pollingTimer)
    return
  // 挂载时不立刻拉取：首页首屏本来就会请求同一份数据，由首页加载完后播种基线；
  // 其他页面延后几秒再建立基线，避免和页面自身的关键请求抢带宽。
  initialTimer = setTimeout(() => {
    initialTimer = null
    void checkNewPosts()
  }, 3000)
  pollingTimer = setInterval(() => {
    void checkNewPosts()
  }, 60 * 1000) // 每1min检查一次
}

// 停止轮询
function stopPolling(): void {
  if (initialTimer) {
    clearTimeout(initialTimer)
    initialTimer = null
  }
  if (pollingTimer) {
    clearInterval(pollingTimer)
    pollingTimer = null
  }
}

// 隐藏通知
function hideNotification(): void {
  newPostsNotification.isVisible = false
}

// 初始化新帖子缓存（在首页加载完成后调用）
async function initNewPostsCache(): Promise<void> {
  if (shouldSuppressNewPosts()) {
    clearNotification()
    return
  }
  const head = await fetchHomeHead(20)
  if (shouldSuppressNewPosts()) {
    clearNotification()
    return
  }
  if (!head)
    return
  cachedHomePostIds.value = head.ids.slice(0, 20)
  lastKnownTotal = head.total
  lastKnownTopId = head.ids[0]
}

/**
 * 设置页/布局拿到推荐设置后调用。
 * 开启「为你推荐」（含灰度生效）时立即停止新帖轮询并清掉提醒。
 */
function setRecommendationModeEnabled(enabled: boolean): void {
  recommendationModeOn.value = enabled
  if (enabled)
    clearNotification()
  syncPolling()
}

/** 首页实际 feedMode 变化时调用；推荐流生效时同样不再提醒新帖。 */
function setRecommendationFeedActive(active: boolean): void {
  recommendationFeedActive.value = active
  if (active)
    clearNotification()
  syncPolling()
}

function syncPolling(): void {
  if (shouldSuppressNewPosts())
    stopPolling()
  else
    startPolling()
}

// 访问新帖子后，从新帖子列表中移除对应的新帖子ID
function removeNewPostId(postId: number): void {
  const index = newPostsNotification.newPostIds.indexOf(postId)
  if (index > -1) {
    newPostsNotification.newPostIds.splice(index, 1)
    newPostsNotification.updatedAt = Date.now()
  }
}

export function useNewPostsStore() {
  return {
    newPostsNotification,
    isPollingNewPosts,

    startPolling,
    stopPolling,
    checkNewPosts,
    seedHomePosts,
    hideNotification,
    initNewPostsCache,
    removeNewPostId,
    setRecommendationModeEnabled,
    setRecommendationFeedActive,
  }
}
