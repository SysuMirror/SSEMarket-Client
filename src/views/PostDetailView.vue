<script setup lang="ts">
import type { Ref } from 'vue'
import type { AssistPostData } from '@/api/assist'

import type { DigestPrefData } from '@/api/digestPref'
import type { LotteryDetail } from '@/api/lottery/lottery'
import type { Comment } from '@/types/comment'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchAssistPost } from '@/api/assist'
import { streamPostComments } from '@/api/browse/commentStream'
import { getCommentsByPostID } from '@/api/browse/getComment'
import { getPostByID } from '@/api/browse/getPost'
import { getDigestPref } from '@/api/digestPref'

import { sendComment } from '@/api/editPostAndComment/editComment'
import { getLotteryDetail } from '@/api/lottery/lottery'
import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import BasicInfo from '@/components/BasicInfo.vue'
import DetailCard from '@/components/card/DetailCard.vue'
import CoinThrowButton from '@/components/CoinThrowButton.vue'
import CommentComposer from '@/components/comment/CommentComposer.vue'
import CommentSortSwitch from '@/components/CommentSortSwitch.vue'
import { isLightboxClosing, showImg } from '@/components/ImageShower'
import LotteryDetailBox from '@/components/LotteryDetailBox.vue'
import MarkdownContainer from '@/components/MarkdownContainer.vue'
import { showMsg } from '@/components/MessageBox'
import BlockButton from '@/components/nova/BlockButton.vue'
import PostAudioButton from '@/components/PostAudioButton.vue'
import PostWatchButton from '@/components/PostWatchButton.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import VoteLink from '@/components/VoteLink.vue'
import { consumeDetailCover, textCoverColorFor } from '@/composables/useDetailCover'
import { isDigestPrefEnabled } from '@/config/digestPref'
import { useNewPostsStore } from '@/store/newPostsStore'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { extractPostImages } from '@/utils/postImages'
import { isPostOwner } from '@/utils/postOwner'
import { strHandler } from '@/utils/strHandler'
import { setTitle } from '@/utils/title'

const { updatePost } = usePostStore()
const { removeNewPostId } = useNewPostsStore()

const CommentCard = defineAsyncComponent(() => import('@/components/card/CommentCard.vue'))
const OldImages = defineAsyncComponent(() => import('@/components/OldImages.vue'))
const AiPostDetailCard = defineAsyncComponent(() => import('@/components/ai-post-assist/AiPostDetailCard.vue'))
const DigestPrefModal = defineAsyncComponent(() => import('@/components/DigestPrefModal.vue'))

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

// 详情页在所有断点都使用正常页面，不再做桌面浮窗；移动端额外提供底部操作条。
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const isOverlay = computed(() => false)
const isMobile = computed(() => !isPC.value)

/**
 * 弹层入场：对齐主流社区的容器生长式过渡——整个弹窗面板（双栏内容完整渲染在内）
 * 以被点卡片矩形为起点，transform 位移+缩放归位（0.4s ease），单一动效源，视觉连贯。
 * 直链/刷新打开无快照则仅靠面板淡入。封面快照只取矩形，封面内容由媒体框自行渲染。
 */
const overlayStageRef = ref<HTMLElement | null>(null)
const overlayMaskRef = ref<HTMLElement | null>(null)

/** 入场起点（被点卡片视口矩形），关闭时反向缩回同一位置 */
let overlayStartRect: { x: number, y: number, width: number, height: number } | null = null

/** 面板无变换时的基础矩形（FLIP 的 L 值） */
function panelBaseRect(panel: HTMLElement): DOMRect {
  const prev = panel.style.transform
  panel.style.transform = 'none'
  const r = panel.getBoundingClientRect()
  panel.style.transform = prev
  return r
}

async function runOverlayIntro() {
  const stage = overlayStageRef.value
  if (!stage || !isOverlay.value)
    return
  const snap = consumeDetailCover()
  overlayStartRect = snap ? { x: snap.x, y: snap.y, width: snap.width, height: snap.height } : null
  if (!overlayStartRect) {
    // 直链/刷新打开：无来源卡片，遮罩自行渐入
    overlayMaskRef.value?.animate(
      [
        { backgroundColor: 'transparent' },
        { backgroundColor: 'rgba(0, 0, 0, 0.22)' },
      ],
      { duration: 250, easing: 'ease', fill: 'forwards' },
    )
    return
  }
  await nextTick()
  const base = panelBaseRect(stage)
  // 舞台锚定视口居中（绝对定位由脚本放置，宽度动画不引起位置漂移）
  stage.style.left = `${Math.max(8, Math.round((window.innerWidth - base.width) / 2))}px`
  stage.style.top = `${Math.max(8, Math.round((window.innerHeight - base.height) / 2))}px`
  // 等比缩放（内容不变形）：scale 由卡片高/舞台高决定，起始布局宽反推使视觉宽恰好等于卡片宽。
  // 起始宽度小于内容布局宽时右栏被舞台裁掉，随宽度展开自然「自左向右展开」
  const s = overlayStartRect.height / base.height
  const startW = overlayStartRect.width / s
  const dx = overlayStartRect.x - base.left
  const dy = overlayStartRect.y - base.top
  // WAAP 程序化动画：不依赖 transition 属性时序，规避样式合并竞态
  stage.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${s})`, width: `${startW}px` },
      { transform: 'none', width: `${base.width}px` },
    ],
    { duration: 400, easing: 'ease' },
  )
  overlayMaskRef.value?.animate(
    [
      { backgroundColor: 'transparent' },
      { backgroundColor: 'rgba(0, 0, 0, 0.22)' },
    ],
    { duration: 400, easing: 'ease', fill: 'forwards' },
  )
}

/**
 * 关闭的路由收尾：优先历史返回，无上级则回首页；兜底只在「导航完全没发生」时
 *  强制定向——任何一次导航完成（含关闭后立即新开的弹窗）都取消兜底
 */
function doCloseNavigation() {
  let navigated = false
  const offGuard = router.afterEach(() => {
    navigated = true
  })
  window.setTimeout(() => {
    offGuard()
    if (!navigated && route.name === 'Postdetail')
      router.replace({ path: '/' })
  }, 500)
  navigateBack()
}

/**
 * 有上级走 back，无上级回首页。灯箱 X 关闭的 history.back() 尚未落地时
 * （popstate 异步派发），history.state 仍是灯箱 pushState(null) 的那条记录，
 * 同步读会误判「无上级」走 replace 丢来源页——见灯箱关闭标记则等一拍重读；
 * 60ms 对宏任务级的 popstate 已足够，标记 200ms 自清保证不会空转
 */
function navigateBack() {
  const state = window.history.state as { back?: string } | null
  if (state?.back) {
    router.back()
    return
  }
  if (isLightboxClosing()) {
    window.setTimeout(navigateBack, 60)
    return
  }
  router.replace({ path: '/' })
}

function closeOverlay() {
  const stage = overlayStageRef.value
  if (!stage || !isOverlay.value || !overlayStartRect) {
    doCloseNavigation()
    return
  }
  const base = panelBaseRect(stage)
  const s = overlayStartRect.height / base.height
  const startW = overlayStartRect.width / s
  const dx = overlayStartRect.x - base.left
  const dy = overlayStartRect.y - base.top
  const endTransform = `translate(${dx}px, ${dy}px) scale(${s})`
  const mask = overlayMaskRef.value
  // 收场（对齐参考站实测）：舞台宽度收缩把右栏裁掉（「右边向左缩掉」），
  // 同时整体等比缩回来源卡片对位；遮罩同步淡出。
  // 末段收尾按帖型分流：
  // - 图帖：图片与卡片同图同位完全重合，只淡出浮层阴影，卸载零感知
  // - 文字帖：舞台大字排版与卡片小字排版无法逐像素一致，末段整体
  //   渐隐，用透明度掩护排版切换，避免文字位置硬跳
  // 声明在后方，但事件触发时已完成初始化。
  // eslint-disable-next-line ts/no-use-before-define
  const isTextPost = !overlayCoverSrc.value
  const firstFrame = isTextPost
    ? { transform: 'none', width: `${base.width}px`, opacity: 1 }
    : { transform: 'none', width: `${base.width}px`, boxShadow: 'rgba(0, 0, 0, 0.14) 0px 8px 32px 0px' }
  const midFrame = isTextPost
    ? { transform: endTransform, width: `${startW}px`, opacity: 1, offset: 0.6 }
    : { transform: endTransform, width: `${startW}px`, boxShadow: 'rgba(0, 0, 0, 0) 0px 8px 32px 0px', offset: 0.7 }
  const lastFrame = isTextPost
    ? { transform: endTransform, width: `${startW}px`, opacity: 0 }
    : { transform: endTransform, width: `${startW}px`, boxShadow: 'rgba(0, 0, 0, 0) 0px 8px 32px 0px' }
  const anim = stage.animate(
    [firstFrame, midFrame, lastFrame],
    { duration: 420, easing: 'ease', fill: 'forwards' },
  )
  mask?.animate(
    [
      { backgroundColor: 'rgba(0, 0, 0, 0.22)' },
      { backgroundColor: 'transparent' },
    ],
    { duration: 420, easing: 'ease' },
  )
  let done = false
  const finish = () => {
    if (done)
      return
    done = true
    doCloseNavigation()
  }
  anim.finished.then(finish).catch(() => {})
  window.setTimeout(finish, 480)
}

function onOverlayKeydown(e: KeyboardEvent) {
  if (!isOverlay.value)
    return
  if (e.key === 'Escape') {
    closeOverlay()
    return
  }
  // 多图帖：左右方向键切换图片
  if (e.key === 'ArrowLeft')
    stepOverlayImage(-1)
  else if (e.key === 'ArrowRight')
    stepOverlayImage(1)
}

// 弹层底部「写评论」：pill 展开编辑器，提交后刷新评论列表并收起
const overlayCompose = ref(false)
const overlayComment = ref('')
const overlaySubmitting = ref(false)
const mobileComposeRef = ref<HTMLElement | null>(null)

/**
 * 收起楼层内联回复编辑器的广播信号：底部编辑器与楼层内联编辑器互斥
 * （两处输入框同时在屏视觉混乱），CommentCard 注入后 watch 此信号自行收起
 */
const dismissInlineReplies = ref(0)
provide('dismissInlineReplies', dismissInlineReplies)

function toggleOverlayCompose() {
  const opening = !overlayCompose.value
  // 展开编辑器前先广播收起楼层内联编辑器；收起方向无需广播
  if (opening)
    dismissInlineReplies.value++
  overlayCompose.value = opening
  if (opening && isMobile.value) {
    // 手机端编辑器放在评论列表下方的文档流里：向下展开并滚入可视区，
    // 不再从固定底栏向上顶，避免键盘弹起后遮挡正文。
    void nextTick(() => {
      mobileComposeRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      mobileComposeRef.value?.querySelector('textarea')?.focus({ preventScroll: true })
    })
  }
}

const post = ref<Post>()
const comments = ref<Comment[]>([])
const lottery = ref<LotteryDetail | null>(null)
const aiAssistData = ref<AssistPostData | null>(null)
const digestBtnVisible = ref(false)
const digestPrefData = ref<DigestPrefData | null>(null)
const showDigestPrefModal = ref(false)

async function submitOverlayComment() {
  if (!post.value || overlaySubmitting.value)
    return
  if (!overlayComment.value.trim()) {
    showMsg('请输入评论内容', 'warning')
    return
  }
  overlaySubmitting.value = true
  try {
    const ok = await sendComment(overlayComment.value, Number(post.value.PostID), userInfo.phone)
    if (ok) {
      overlayComment.value = ''
      overlayCompose.value = false
      await commentHandler()
    }
    else {
      showMsg('评论失败，请稍后再试', 'error')
    }
  }
  catch (e) {
    console.error(e)
    showMsg('评论失败，请稍后再试', 'error')
  }
  finally {
    overlaySubmitting.value = false
  }
}

function onCoinsThrown(myCoins: number, coinNum: number) {
  if (!post.value)
    return
  post.value.MyCoins = myCoins
  post.value.Coin = coinNum
}

/** 底部数据条的点赞：先走接口，再同步状态 */
async function likeFromBar() {
  if (!post.value)
    return
  try {
    await likePost(post.value.PostID, userInfo.phone)
  }
  catch (e) {
    showMsg('失败')
    console.error(e)
    return
  }
  infoChange('like')
}

/* ===== 移动端沉浸页：顶部条 / 底部操作条（评论提交复用弹层 overlay* 链路） ===== */

/** 作者用户 ID：头像链去个人主页 + 正文 @ 提及预解析（与 DetailCard 同规则） */
const profileOwnerId = computed(() => {
  const p = post.value
  if (!p)
    return 0
  const n = Number(p.UserID ?? (p as { userID?: number }).userID ?? (p as { user_id?: number }).user_id)
  return Number.isFinite(n) && n > 0 ? n : 0
})

const detailIsOwner = computed(() => (post.value ? isPostOwner(post.value, userInfo) : false))

/** 正文 @ 昵称预解析列表（作者本人） */
const extraMentionUsers = computed(() => {
  const p = post.value
  const list: Array<{ name: string, userID: number }> = []
  const name = (p?.UserName || '').trim()
  const id = profileOwnerId.value
  if (name && id > 0)
    list.push({ name, userID: id })
  return list
})

/** 元信息发布时间（正文之后 12px 灰字） */
const postTimeText = computed(() => {
  const p = post.value
  if (!p?.PostTime)
    return ''
  return new Date(p.PostTime).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

/** 顶部条「收藏」：走 savePost 接口，成功后经既有 infoChange('save') 同步状态（防抖防连点） */
const saveFromTopbar = debounceAsync(async () => {
  const p = post.value
  if (!p)
    return
  try {
    const { ok, msg, isSaved } = await savePost(p.PostID, userInfo.phone)
    if (!ok) {
      showMsg(msg || '失败了:-(', 'error')
      return
    }
    infoChange('save', isSaved ?? !p.IsSaved)
  }
  catch (e) {
    console.error(e)
    showMsg('失败了:-(', 'error')
  }
})

/** 移动端键盘高度：键盘弹起时 visualViewport 收缩，底部操作条整体抬升（与 ChatView 同思路） */
const keyboardInset = ref(0)

function syncKeyboardInset() {
  if (!isMobile.value) {
    keyboardInset.value = 0
    return
  }
  const vv = window.visualViewport
  if (!vv) {
    keyboardInset.value = 0
    return
  }
  keyboardInset.value = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
}

/** 底部固定区实测高度（扣除安全区 padding）：正文底部预留随之伸缩，评论编辑器展开时不盖最后楼层 */
const pdBottomRef = ref<HTMLElement | null>(null)
const pdBottomH = ref(88)
let pdBottomRO: ResizeObserver | null = null

watch(pdBottomRef, (el) => {
  pdBottomRO?.disconnect()
  if (!el)
    return
  const measure = () => {
    const pad = Number.parseFloat(getComputedStyle(el).paddingBottom) || 0
    pdBottomH.value = Math.max(88, Math.round(el.offsetHeight - pad))
  }
  measure()
  pdBottomRO = new ResizeObserver(measure)
  pdBottomRO.observe(el)
})

/** 楼层内联回复编辑器聚焦时让位：底部固定条临时隐藏（键盘+抬升的不透明固定条会双重遮挡聚焦框） */
const inlineComposeFocused = ref(false)
let inlineBlurTimer: ReturnType<typeof setTimeout> | undefined

function isEditableTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el)
    return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}

function onMobileFocusIn(e: FocusEvent) {
  if (isPC.value)
    return
  const el = e.target as HTMLElement | null
  if (!isEditableTarget(el) || el?.closest('.pd-m-bottom, .pd-m-inline-compose'))
    return
  if (inlineBlurTimer) {
    clearTimeout(inlineBlurTimer)
    inlineBlurTimer = undefined
  }
  inlineComposeFocused.value = true
  // 反向互斥：楼层内联编辑器聚焦时收掉底部编辑器，否则 blur 后底部条恢复会与内联框并排
  overlayCompose.value = false
}

function onMobileFocusOut(e: FocusEvent) {
  if (isPC.value || !isEditableTarget(e.target))
    return
  // 延迟回落：点发送钮时先 blur 后 click，立刻恢复会让首次点击落空（与壳层同思路）
  if (inlineBlurTimer)
    clearTimeout(inlineBlurTimer)
  inlineBlurTimer = setTimeout(() => {
    inlineComposeFocused.value = false
    inlineBlurTimer = undefined
  }, 280)
}

/**
 * 断点跨越（缩放窗口）时组件不重挂：移动→PC 补一次遮罩渐入（入场动画只在挂载时跑过）；
 * PC→移动撤销遮罩上残留的 fill 动画，避免持久化的半透明背景盖住沉浸页白底。
 */
watch(isOverlay, (pc) => {
  const mask = overlayMaskRef.value
  if (!mask)
    return
  if (!pc) {
    mask.getAnimations().forEach(a => a.cancel())
    return
  }
  if (route.name !== 'Postdetail')
    return
  nextTick(() => {
    mask.animate(
      [
        { backgroundColor: 'transparent' },
        { backgroundColor: 'rgba(0, 0, 0, 0.22)' },
      ],
      { duration: 250, easing: 'ease', fill: 'forwards' },
    )
  })
})

/** 弹层媒体区图片列表：与瀑布流卡片同源提取（多图帖支持左右切换，首图即卡片封面） */
const overlayImages = computed<string[]>(() => {
  if (!post.value)
    return []
  return extractPostImages(post.value, 9)
})

const overlayCoverSrc = computed(() => overlayImages.value[0] ?? '')

const overlayCoverPastel = computed(() => {
  if (!post.value || overlayCoverSrc.value)
    return undefined
  return textCoverColorFor(post.value.PostID)
})

/** 多图切换：当前下标与步进（到端点循环回绕，对齐主流社区交互） */
const overlayImgIndex = ref(0)

function stepOverlayImage(delta: number) {
  const total = overlayImages.value.length
  if (total < 2)
    return
  overlayImgIndex.value = (overlayImgIndex.value + delta + total) % total
}

// 换帖时回到首图（FLIP 落定内容与卡片封面保持一致）
watch(() => post.value?.PostID, () => {
  overlayImgIndex.value = 0
})

/**
 * 详情页 AI 回答：只读数据库留底，不生成。
 * 生成只发生在两处——发帖后 PostView 自动预生成、pod 常驻补量进程兜底；
 * 这里无留底就什么都不显示，绝不现场触发生成。
 */
async function resolveAssistForPost(p: Post): Promise<void> {
  try {
    const saved = await fetchAssistPost(p.PostID)
    if (saved)
      aiAssistData.value = saved
  }
  catch {
    // 静默：AI 区域不可用不影响详情页
  }
}

/**
 * 日报人工倾向（digest-pref）：非白名单/编译开关关闭时提前返回——
 * 不发任何 digest-pref 请求，弹窗 chunk 由 defineAsyncComponent 惰性加载，
 * 按钮仅在当前帖为最新一期日报帖（daily_post_id 匹配）时出现。
 */
function currentPostId(): number | null {
  const n = Number(route.params.id)
  return Number.isFinite(n) && n > 0 ? n : null
}

async function refreshDigestPref() {
  if (!isDigestPrefEnabled(userInfo.name))
    return
  const data = await getDigestPref()
  digestPrefData.value = data
  const pid = currentPostId()
  digestBtnVisible.value = !!data?.daily_post_id && pid === Number(data.daily_post_id)
}

async function onPrefModalClose() {
  showDigestPrefModal.value = false
  await refreshDigestPref()
}

type CommentTimeOrder = 'desc' | 'asc'

function commentTimeMs(c: Comment): number {
  const raw = c.CommentTime as unknown
  if (typeof raw === 'number' && Number.isFinite(raw))
    return raw
  if (!raw || typeof raw !== 'string')
    return 0
  let ms = Date.parse(raw)
  if (Number.isFinite(ms))
    return ms
  const normalized = raw.trim().replace(' ', 'T')
  ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : 0
}

const commentTimeOrder = ref<CommentTimeOrder>('desc')
const sortedComments = computed(() => {
  const list = [...comments.value]
  list.sort((a, b) => {
    const diff = commentTimeMs(b) - commentTimeMs(a)
    if (diff !== 0)
      return commentTimeOrder.value === 'desc' ? diff : -diff
    return commentTimeOrder.value === 'desc'
      ? b.PcommentID - a.PcommentID
      : a.PcommentID - b.PcommentID
  })
  return list
})

function syncCommentCount() {
  let len = 0
  for (const comment of comments.value) {
    if (comment.SubComments)
      len += comment.SubComments.length
    len += 1
  }
  if (post.value)
    post.value.Comment = len
}

function commentsSignature(list: Comment[]): string {
  return list.map(c => `${c.PcommentID}:${c.Content}:${(c.SubComments ?? []).map(sc => `${sc.ccommentID}:${sc.content}`).join(',')}`).join('|')
}

async function commentHandler() {
  if (!post.value)
    return
  overlayCompose.value = false
  await getCommentList()
  syncCommentCount()
}

async function loadLottery() {
  if (!post.value?.IsLottery) {
    lottery.value = null
    return
  }
  const ID = Number(route.params.id)
  lottery.value = await getLotteryDetail(ID, userInfo.phone)
}

async function getCommentList() {
  try {
    const ID = Number(route.params.id)
    const curComments = await getCommentsByPostID(ID, userInfo.phone)
    comments.value = (curComments ?? []) as Comment[]
  }
  catch (e) {
    showMsg(`获取评论失败: ${e}`)
  }
}

/* ---------- 评论区实时更新（SSE 推送，小秋异步回帖无需手动刷新） ---------- */
let commentStreamAbort: AbortController | null = null
let commentStreamRetryTimer: number | null = null
let commentStreamRetry = 0
let commentRefreshTimer: number | null = null
let commentRefreshRunning = false
let commentRefreshAgain = false

function stopCommentStreamConnection() {
  if (commentStreamAbort) {
    commentStreamAbort.abort()
    commentStreamAbort = null
  }
  if (commentStreamRetryTimer !== null) {
    clearTimeout(commentStreamRetryTimer)
    commentStreamRetryTimer = null
  }
}

function stopCommentRealtime() {
  stopCommentStreamConnection()
  if (commentRefreshTimer !== null) {
    clearTimeout(commentRefreshTimer)
    commentRefreshTimer = null
  }
}

async function refreshCommentsSilently() {
  if (commentRefreshRunning) {
    commentRefreshAgain = true
    return
  }
  const ID = currentPostId()
  if (!ID)
    return
  commentRefreshRunning = true
  try {
    const raw = await getCommentsByPostID(ID, userInfo.phone)
    const next = (raw ?? []) as Comment[]
    // 只在评论结构/正文真的变化时替换，避免无谓重渲染或冲掉本地交互状态
    if (commentsSignature(next) !== commentsSignature(comments.value)) {
      comments.value = next
      syncCommentCount()
    }
  }
  finally {
    commentRefreshRunning = false
    if (commentRefreshAgain) {
      commentRefreshAgain = false
      void refreshCommentsSilently()
    }
  }
}

function scheduleCommentRefresh() {
  if (commentRefreshTimer !== null)
    return
  commentRefreshTimer = window.setTimeout(() => {
    commentRefreshTimer = null
    void refreshCommentsSilently()
  }, 120)
}

async function connectCommentStream() {
  stopCommentStreamConnection()
  const ID = currentPostId()
  if (!ID || document.hidden)
    return
  const ctrl = new AbortController()
  commentStreamAbort = ctrl
  try {
    await streamPostComments(ID, {
      onOpen: () => { commentStreamRetry = 0 },
      onComment: () => scheduleCommentRefresh(),
    }, ctrl.signal)
    if (ctrl.signal.aborted)
      return
    throw new Error('comment stream closed')
  }
  catch {
    if (ctrl.signal.aborted)
      return
    commentStreamRetry = Math.min(commentStreamRetry + 1, 5)
    commentStreamRetryTimer = window.setTimeout(() => {
      commentStreamRetryTimer = null
      void connectCommentStream()
    }, 1000 * commentStreamRetry)
  }
}

function onCommentVisibilityChange() {
  if (document.hidden) {
    stopCommentStreamConnection()
    return
  }
  void refreshCommentsSilently()
  void connectCommentStream()
}

async function clickHandler(event: MouseEvent) {
  const el = event.target as HTMLElement
  if (!el || el.closest('.md-code-block__copy'))
    return
  if (el.tagName === 'IMG' && !el.classList.contains('user-avatar-img')) {
    showImg(strHandler('postImg', (el as HTMLImageElement).src))
  }
}

function infoChange(type: 'like' | 'save' | 'delete' | 'comment' | 'privacy', payload?: boolean) {
  const ID = Number(route.params.id)
  if (type === 'save')
    updatePost(ID, type, undefined, payload)
  else
    updatePost(ID, type, type === 'privacy' ? payload : undefined)
  switch (type) {
    case 'like':
      post.value!.IsLiked = !post.value!.IsLiked
      post.value!.Like += post.value!.IsLiked ? 1 : -1
      break
    case 'save':
      post.value!.IsSaved = payload ?? !post.value!.IsSaved
      break
    case 'delete':
      router.push('/')
      break
    case 'comment':
      commentHandler()
      break
    case 'privacy':
      post.value!.IsPrivate = payload ?? !post.value!.IsPrivate
      break
  }
}

/** 帖子主数据加载（挂载与详情间跳转共用） */
async function loadPostData(ID: number) {
  // 正文与评论都只依赖帖子 ID：并行拉取，省掉一次串行往返
  const [curPost] = await Promise.all([
    getPostByID(ID, userInfo.phone),
    getCommentList(),
  ])
  post.value = curPost as Post
  setTitle(post.value.Title)
  // 加载 AI 回答留底（只读，不生成；与抽奖并行加载，静默失败）
  void resolveAssistForPost(post.value)
  // 白名单用户拉取日报倾向状态（决定「调整日报倾向」按钮可见性；静默失败）
  void refreshDigestPref()
  await loadLottery()
  removeNewPostId(ID)
  void connectCommentStream()
}

/** 详情间跳转（/postdetail/1 → /postdetail/2）：布局层挂载的实例不随路由重挂，主动换数据 */
watch(() => route.params.id, (nid, oid) => {
  const n = Number(nid)
  if (oid === undefined || !Number.isFinite(n) || n <= 0 || n === Number(oid))
    return
  overlayCompose.value = false
  stopCommentRealtime()
  applyPostPreview()
  window.scrollTo({ top: 0, behavior: 'auto' })
  loadPostData(n).catch((e) => {
    showMsg(`获取帖子失败: ${e}`)
  })
})

onMounted(async () => {
  window.addEventListener('keydown', onOverlayKeydown)
  document.addEventListener('visibilitychange', onCommentVisibilityChange)
  window.visualViewport?.addEventListener('resize', syncKeyboardInset)
  window.visualViewport?.addEventListener('scroll', syncKeyboardInset)
  void runOverlayIntro()
  // 乐观渲染：卡片点击时随路由 state 带来的帖子摘要先上屏（弹层生长动画期间右栏即有内容），接口回来后覆盖
  applyPostPreview()
  // 详情页与全站一致使用普通文档流，进入时回到顶部。
  nextTick(() => window.scrollTo({ top: 0, behavior: 'auto' }))
  try {
    await loadPostData(Number(route.params.id))
  }
  catch (e) {
    showMsg(`获取帖子失败: ${e}`)
  }
})

/** 路由 state 里的帖子摘要（PostCard 点击时写入）：立即铺满弹层基础信息 */
function applyPostPreview() {
  const raw = history.state?.postPreview
  if (!raw)
    return
  try {
    const preview = typeof raw === 'string' ? JSON.parse(raw) : raw
    post.value = { ...preview } as Post
  }
  catch {
    // 摘要损坏则等接口
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onOverlayKeydown)
  document.removeEventListener('visibilitychange', onCommentVisibilityChange)
  stopCommentRealtime()
  window.visualViewport?.removeEventListener('resize', syncKeyboardInset)
  window.visualViewport?.removeEventListener('scroll', syncKeyboardInset)
  pdBottomRO?.disconnect()
  if (inlineBlurTimer)
    clearTimeout(inlineBlurTimer)
})
</script>

<template>
  <Teleport to="body" :disabled="!isOverlay">
    <div
      ref="overlayMaskRef"
      class="post-detail-desktop-full"
      @click.self="isOverlay && closeOverlay()"
    >
      <button
        v-if="isOverlay"
        type="button"
        class="post-detail-overlay__close"
        aria-label="关闭"
        @click="closeOverlay"
      >
        <Icon icon="tabler:x" width="20" height="20" aria-hidden="true" />
      </button>
      <!-- PC 弹层舞台：等比缩放 + 宽度裁剪动画。右栏随舞台宽度收展被裁掉/露出，
           形成「打开时右边自左向右展开、关闭时先收掉右边再让图缩回卡片」 -->
      <div v-if="isOverlay" ref="overlayStageRef" class="post-detail-stage" @click.self="closeOverlay()">
        <div
          class="post-detail-page post-detail-page--overlay"
          @click="clickHandler"
          @comment-handle="commentHandler"
        >
          <!-- 弹层：容器即媒体框，做容器生长式入场（等比缩放 + 宽度展开，从来源卡片矩形归位）；
               右侧信息栏绝对定位外挂在媒体框右缘，随容器缩放自然形成「自左向右展开」 -->
          <div
            v-if="post"
            data-overlay-cover
            class="overlay-media-frame"
            :class="{ 'overlay-media-frame--pastel': !overlayCoverSrc }"
            :style="!overlayCoverSrc ? { background: overlayCoverPastel } : undefined"
          >
            <template v-if="overlayCoverSrc">
              <!-- 多图帖：全部图堆叠淡入切换，首图即卡片封面（点击图片走灯箱看全图） -->
              <img
                v-for="(src, i) in overlayImages"
                :key="src"
                :src="src"
                class="overlay-media-img"
                :class="{ 'overlay-media-img--active': i === overlayImgIndex }"
                :loading="i === 0 ? 'eager' : 'lazy'"
                alt=""
              >
              <template v-if="overlayImages.length > 1">
                <button
                  type="button"
                  class="overlay-media-nav overlay-media-nav--prev"
                  aria-label="上一张"
                  @click.stop="stepOverlayImage(-1)"
                >
                  <Icon icon="tabler:chevron-left" width="20" height="20" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="overlay-media-nav overlay-media-nav--next"
                  aria-label="下一张"
                  @click.stop="stepOverlayImage(1)"
                >
                  <Icon icon="tabler:chevron-right" width="20" height="20" aria-hidden="true" />
                </button>
                <span class="overlay-media-count">{{ overlayImgIndex + 1 }} / {{ overlayImages.length }}</span>
              </template>
            </template>
            <template v-else>
              <Icon icon="tabler:quote-filled" width="80" height="80" class="overlay-media-quote" aria-hidden="true" />
              <h3 class="overlay-media-title">
                {{ post.Title || '' }}
              </h3>
              <span class="overlay-media-mark" aria-hidden="true" />
            </template>
          </div>
          <aside class="post-detail-overlay__aside">
            <div class="post-detail-overlay__right-scroll">
              <DetailCard
                v-if="post"
                region="meta"
                :post="post"
                @info-change="infoChange"
                @watch-change="(w) => { if (post) post.IsWatched = w }"
              />
              <!-- 码住/投票：紧跟正文之后 -->
              <div v-if="post" class="post-detail-overlay__quick-actions">
                <PostWatchButton
                  :post-i-d="post.PostID"
                  :watched="!!post.IsWatched"
                  variant="prominent"
                  @watched-change="(w) => { if (post) post.IsWatched = w }"
                />
                <VoteLink :post-i-d="post.PostID" variant="prominent" />
              </div>
              <section v-if="post && lottery" class="lottery-detail-wrap">
                <LotteryDetailBox
                  :post-i-d="post.PostID"
                  :lottery="lottery"
                  @refresh="loadLottery"
                />
              </section>
              <AiPostDetailCard
                v-if="post && aiAssistData"
                :data="aiAssistData"
                :post-id="post.PostID"
              />
              <button
                v-if="digestBtnVisible"
                class="digest-pref-entry"
                type="button"
                @click="showDigestPrefModal = true"
              >
                调整日报倾向
              </button>
              <section v-if="post" class="comment-panel">
                <header class="comment-panel__header">
                  <h2 class="comment-panel__title">
                    评论
                    <span class="comment-panel__count">{{ post.Comment }}</span>
                  </h2>
                  <CommentSortSwitch v-model="commentTimeOrder" />
                </header>
                <CommentCard
                  v-for="c in sortedComments"
                  :key="c.PcommentID"
                  :comment="c"
                  :post-id="post.PostID"
                  :commentable="true"
                  :is-dense="false"
                />
              </section>
            </div>
            <div v-if="post && overlayCompose" class="post-detail-overlay__compose">
              <CommentComposer
                v-model="overlayComment"
                :submitting="overlaySubmitting"
                placeholder="写下你的评论…"
                @send="submitOverlayComment"
              />
            </div>
            <footer v-if="post" class="post-detail-overlay__actionbar">
              <button
                type="button"
                class="post-detail-overlay__comment-pill"
                @click="toggleOverlayCompose"
              >
                <Icon icon="tabler:pencil" width="16" height="16" aria-hidden="true" />
                写评论…
              </button>
              <div class="post-detail-overlay__actions">
                <BasicInfo
                  time=""
                  hide-time
                  layout="inline"
                  :browse="post.Browse"
                  :comment="post.Comment"
                  :is-like="post.IsLiked"
                  :like="post.Like"
                  @like-change="likeFromBar"
                />
              </div>
            </footer>
          </aside>
        </div>
      </div>
      <div
        v-if="!isOverlay"
        class="post-detail-page post-detail-page--desktop"
        :style="{ '--pd-bottom-h': `${pdBottomH}px` }"
        @click="clickHandler"
        @comment-handle="commentHandler"
        @focusin="onMobileFocusIn"
        @focusout="onMobileFocusOut"
      >
        <!-- 移动端沉浸页：本页自备顶部条 / 内容区 / 底部操作条（安全区自行让位） -->
        <header class="pd-m-topbar">
          <!-- 手机端返回：有上级走 back，无上级回首页（桌面端有全局导航，不显示） -->
          <button
            type="button"
            class="pd-m-topbar__back"
            aria-label="返回"
            @click="navigateBack()"
          >
            <Icon icon="tabler:arrow-left" width="20" height="20" aria-hidden="true" />
          </button>
          <div class="pd-m-topbar__author">
            <UserAvatar
              v-if="post"
              :src="post.UserAvatar"
              :user-id="profileOwnerId"
              :user-identity="post.UserIdentity"
              :user-name="post.UserName"
              :user-score="!post.IsAnonymous ? post.UserScore : 0"
              :user-title="post.IsAnonymous ? '' : post.UserTitle"
            />
          </div>
          <BlockButton
            v-if="post && profileOwnerId > 0 && !detailIsOwner"
            compact
            :user-id="profileOwnerId"
            :user-name="post.UserName"
          />
          <button
            v-if="post"
            type="button"
            class="pd-m-topbar__save"
            :class="{ 'pd-m-topbar__save--on': post.IsSaved }"
            :aria-pressed="!!post.IsSaved"
            @click="saveFromTopbar()"
          >
            <Icon
              :icon="post.IsSaved ? 'tabler:bookmark-filled' : 'tabler:bookmark'"
              width="17"
              height="17"
              aria-hidden="true"
            />
            {{ post.IsSaved ? '已收藏' : '收藏' }}
          </button>
        </header>

        <div v-if="post" class="pd-m-body">
          <div class="pd-m-titlewrap">
            <span v-if="post.IsPrivate" class="pd-m-private-badge">仅自己可见</span>
            <h1 class="pd-m-title">
              {{ post.Title || '' }}
            </h1>
          </div>
          <MarkdownContainer
            :markdown-content="post.Content || 'loading'"
            group-images
            open-links-in-new-tab
            :extra-mention-users="extraMentionUsers"
          />
          <OldImages v-if="post.Photos" :photos="post.Photos" />
          <div class="pd-m-time">
            {{ postTimeText }}
          </div>
          <!-- 帖子操作：浏览/评论/点赞统计 + 投币/评论/码住/投票，统一轻量文字按钮 -->
          <div v-if="post" class="pd-m-audio">
            <PostAudioButton :post-id="post.PostID" />
          </div>
          <div class="pd-m-actions">
            <BasicInfo
              time=""
              hide-time
              layout="inline"
              :browse="post.Browse"
              :comment="post.Comment"
              :is-like="post.IsLiked"
              :like="post.Like"
              @like-change="likeFromBar"
            />
            <div class="pd-m-actions__buttons">
              <CoinThrowButton
                target-type="post"
                :target-i-d="post.PostID"
                :my-coins="post.MyCoins"
                :coin-num="post.Coin"
                :self="profileOwnerId === userInfo.userID"
                variant="muted"
                @thrown="onCoinsThrown"
              />
              <button type="button" class="pd-m-action" @click="toggleOverlayCompose">
                <Icon icon="tabler:message-circle" width="15" height="15" />
                评论
              </button>
              <PostWatchButton
                :post-i-d="post.PostID"
                :watched="!!post.IsWatched"
                variant="muted"
                @watched-change="(w) => { if (post) post.IsWatched = w }"
              />
              <VoteLink :post-i-d="post.PostID" variant="muted" />
            </div>
          </div>
          <section v-if="lottery" class="lottery-detail-wrap">
            <LotteryDetailBox
              :post-i-d="post.PostID"
              :lottery="lottery"
              @refresh="loadLottery"
            />
          </section>
          <AiPostDetailCard
            v-if="aiAssistData"
            :data="aiAssistData"
            :post-id="post.PostID"
          />
          <button
            v-if="digestBtnVisible"
            class="digest-pref-entry"
            type="button"
            @click="showDigestPrefModal = true"
          >
            调整日报倾向
          </button>
          <!-- 根评论编辑器：紧跟正文之后，向下展开；不再占用固定底栏遮挡评论 -->
          <div class="pd-root-comment">
            <button
              type="button"
              class="pd-root-comment__trigger"
              :aria-expanded="overlayCompose"
              @click="toggleOverlayCompose"
            >
              <Icon icon="tabler:message-circle" width="17" height="17" aria-hidden="true" />
              {{ overlayCompose ? '收起评论编辑器' : '写下这条帖子的评论' }}
            </button>
            <span>{{ post.Comment ? `${post.Comment} 条讨论` : '还没有评论，来聊聊吧' }}</span>
          </div>
          <div v-if="overlayCompose" ref="mobileComposeRef" class="pd-m-inline-compose">
            <CommentComposer
              v-model="overlayComment"
              :submitting="overlaySubmitting"
              placeholder="写下你的评论…"
              @send="submitOverlayComment"
            />
          </div>
          <!-- 评论区：共 N 条评论 + 排序切换 + 楼层列表 -->
          <section class="comment-panel pd-m-comments">
            <header class="comment-panel__header">
              <h2 class="comment-panel__title">
                共 {{ post.Comment }} 条评论
              </h2>
              <CommentSortSwitch v-model="commentTimeOrder" />
            </header>
            <CommentCard
              v-for="c in sortedComments"
              :key="c.PcommentID"
              :comment="c"
              :post-id="post.PostID"
              :commentable="true"
              :is-dense="false"
            />
          </section>
        </div>
      </div>
      <DigestPrefModal
        v-if="showDigestPrefModal"
        :data="digestPrefData"
        @close="onPrefModalClose"
      />
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
/* ===== PC 弹层模式：信息流点入时全屏遮罩 + 居中卡片，feed 原地保留 ===== */
.post-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 2600;
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 3.5vh 16px 24px;
  overflow-y: auto;
  /* 遮罩透明度完全由 WAAP 管理（CSS 恒透明）：
     静态值会在动画注册前后的帧来回跳变，产生「闪一下」 */
  background: transparent;
}

@keyframes overlay-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.post-detail-overlay__close {
  position: fixed;
  top: 18px;
  left: 18px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin: 0;
  padding: 0;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  transition: background 0.15s ease;

  &:hover {
    background: rgba(0, 0, 0, 0.5);
  }
}

/* 桌面详情页根：正常文档流，不再 fixed 浮窗 */
.post-detail-desktop-full {
  position: static;
  inset: auto;
  z-index: auto;
  overflow: visible;
  background: transparent;
}

/* 移动端沉浸页根：fixed 全屏接管，白底铺满，滚动发生在层内 */
.post-detail-mobile-full {
  position: fixed;
  inset: 0;
  z-index: 1500; /* 沉浸态站点底栏/顶栏已隐藏，层级只需盖住常规内容 */
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-card);
}

/* 弹层舞台：等比缩放 + 宽度动画的载体。内容（媒体框 + 右栏）布局恒定，
   舞台宽度收缩时右栏被 overflow 裁掉——「右边向左缩掉」；随后舞台整体
   缩回来源卡片。left/top 与动画宽度由脚本按视口与来源卡片计算 */
.post-detail-stage {
  position: absolute;
  z-index: 2;
  /* FLIP 换算以左上角为基准（起点位移/缩放均按卡片左上角推算） */
  transform-origin: top left;
  overflow: hidden;
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-float);
  background: var(--color-tag-bg);
}

/* 双类名提高权重：基础 .post-detail-page 规则在后方，需覆盖其列方向与宽度。
   内容布局恒定：媒体框 3:4 + 右栏定宽，宽度超出舞台的部分被裁剪 */
.post-detail-page.post-detail-page--overlay {
  --overlay-aside-w: min(420px, 34vw);
  display: flex;
  flex-direction: row;
  align-items: stretch;
  width: max-content;
  max-width: none;
  height: min(86vh, 900px);
  margin: 0;
  padding: 0;
  overflow: visible;
  background: transparent;
  box-shadow: none;
}

.overlay-media-frame {
  position: relative;
  flex: none;
  height: 100%;
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  overflow: hidden;
  border-radius: 0;
}

/* 媒体图堆叠：active 张淡入显示，其余透明待命（换图零白屏）；
   cover 裁切与卡片一致，容器生长全程首图连续无交接（看全图点击图片走灯箱） */
.overlay-media-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.overlay-media-img--active {
  opacity: 1;
}

/* 多图切换：两侧悬浮箭头 + 右上计数胶囊 */
.overlay-media-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: rgba(0, 0, 0, 0.52);
  }

  &--prev {
    left: 14px;
  }

  &--next {
    right: 14px;
  }
}

.overlay-media-count {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 3;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  font-size: 12px;
  line-height: 1.5;
  pointer-events: none;
}

/* 文字帖排版：与卡片文字封面同构（引号左上/标题居中/短横线右下），
   尺寸整体放大约 2.2 倍——入场缩放起点处视觉与卡片封面一致，落定为海报式大字 */
.overlay-media-frame--pastel {
  padding: 48px 44px;
  align-items: flex-start;
  gap: 18px;
  color: var(--color-text);
}

.overlay-media-quote {
  position: absolute;
  top: 30px;
  left: 30px;
  opacity: 0.22;
}

.overlay-media-title {
  margin: 0;
  max-width: 100%;
  font-size: 34px;
  line-height: 1.55;
  font-weight: 600;
  text-align: left;
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* 右下短横线装饰：与卡片文字封面同款 */
.overlay-media-mark {
  position: absolute;
  right: 28px;
  bottom: 20px;
  width: 26px;
  height: 3px;
  border-radius: 2px;
  background: rgba(0, 0, 0, 0.22);
}

/* 弹层右栏：流内定宽列（舞台宽度收缩时被裁掉，形成向左收起），
   信息流 + 评论一体滚动，底部数据条钉住 */
.post-detail-overlay__aside {
  flex: none;
  display: flex;
  flex-direction: column;
  width: var(--overlay-aside-w);
  min-width: 0;
  background: var(--color-card);
  overflow: hidden;
}

.post-detail-overlay__right-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.post-detail-overlay__right-scroll .lottery-detail-wrap {
  box-sizing: border-box;
  margin: 12px 0 0;
  padding: 0 20px;
}

.post-detail-overlay__right-scroll .comment-panel {
  margin: 14px 0 0;
  padding: 12px 20px 24px;
  border-top: 1px solid var(--color-border);
}

.post-detail-overlay__right-scroll .comment-panel__header {
  margin: 0 0 8px;
}

/* 码住/投票：紧跟正文之后的快捷操作行 */
.post-detail-overlay__quick-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 2px 0 0;
  padding: 10px 20px 0;
}

/* 弹层评论编辑器：展开时位于操作条正上方 */
.post-detail-overlay__compose {
  flex-shrink: 0;
  box-sizing: border-box;
  padding: 12px 20px 0;
  background: var(--color-card);
}

/* 底部操作条：写评论 pill + 码住/投票 + 浏览/评论/点赞（对齐参考站） */
.post-detail-overlay__actionbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  padding: 10px 20px calc(10px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--color-border);
  background: var(--color-card);
}

.post-detail-overlay__comment-pill {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: auto;
  margin: 0;
  max-width: 420px;
  padding: 4px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: transparent;
    color: var(--color-text);
  }
}

.post-detail-overlay__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  margin-left: auto;

  :deep(.basic-info) {
    width: auto;
  }

  :deep(.basic-info__stats) {
    margin: 0;
    padding: 0;
    border: none;
  }

  :deep(.basic-info__stats-group) {
    justify-content: flex-end;
    gap: 14px;
  }

  :deep(.basic-info__icon) {
    width: 19px;
    height: 19px;
  }

  :deep(.basic-info__stat) {
    font-size: 13px;
  }
}

/* 笔记式排版：主内容列居中，桌面端 840px，双端由 .content 的 5% 留白兜底 */
.post-detail-page {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 12px 2px 48px;
  color: var(--color-text);
  background: var(--color-card);
}

/* 抽奖盒跟随主列满宽，与帖子卡片同宽对齐 */
.lottery-detail-wrap {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  margin: 12px 0 0;
}

/* 评论区头部：标题 + 计数胶囊 + 排序切换（面板视觉交给 comment-ui 全局层） */
.comment-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 20px 0 0;
  padding: 0;
  border: none;
  background: transparent;
  flex-wrap: nowrap;
}

.comment-panel__title {
  margin: 0;
  flex: 1;
  min-width: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--color-text);
}

/* 计数：弱化文字，不再使用胶囊 */
.comment-panel__count {
  display: inline-block;
  margin-left: 6px;
  padding: 0;
  vertical-align: 1px;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-muted);
  background: transparent;
}

/* 日报倾向入口：幽灵胶囊，右缘与卡片内边距对齐 */
.digest-pref-entry {
  align-self: flex-end;
  margin: 12px 14px 0 0;
  padding: 6px 16px;
  min-height: 32px;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  background: transparent;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background 0.15s ease;

  &:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
  }
}

/* ===== 移动端沉浸详情页（meta.immersive）：顶部条 / 内容区 / 底部操作条 =====
   置于基础 .post-detail-page 规则之后，同特异性靠源顺序覆盖其 padding/max-width */

/* 根容器：去掉基础留白，沉浸页通铺白底；高度撑满滚动区避免短内容露底 */
.post-detail-page--mobile {
  min-height: 100%;
  padding: 0;
}

/* 顶部条：固定吸顶（同时盖住壳层隐藏顶栏留下的空条），
   高度 = 壳层顶栏变量 + 顶部安全区，白底 + 底部发丝分割线 */
.pd-m-topbar {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  height: calc(var(--layout-header-h, 44px) + env(safe-area-inset-top, 0px));
  padding: env(safe-area-inset-top, 0px) 8px 0;
  background: var(--color-card);
  border-bottom: 1px solid var(--color-hr);
}

/* 圆形返回钮：有历史则 back，否则回首页（复用 closeOverlay 兜底）。
   统一全站沉浸头返回钮规格 = 40px 透明圆钮（基准 = 搜索页），原为 32px 灰底实心 */
.pd-m-topbar__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  min-width: 40px;
  height: 40px;
  margin: 0;
  padding: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text);
  transition: background 0.15s ease;

  &:hover {
    background: var(--color-hover);
  }
}

/* 作者：32px 圆头像 + 昵称 15px/600（点头像去主页由 UserAvatar 自带） */
.pd-m-topbar__author {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;

  :deep(.user) {
    --userImage: 32px;
    /* 撑满可用宽度并允许收缩：超长昵称才能触发省略号，而不是顶到右侧按钮下面 */
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: 32px;
    min-height: 32px;
  }

  :deep(.user__cluster) {
    align-items: center;
    min-height: 32px;
  }

  :deep(.user-meta) {
    margin-left: 8px;
    justify-content: center;
  }

  :deep(.user-name) {
    font-size: 15px;
    font-weight: 600;
  }
}

/* 收藏钮：图标 + 文字，激活态主色软底（走 savePost/infoChange 链路） */
.pd-m-topbar__save {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  gap: 4px;
  min-height: 32px;
  margin: 0;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--on,
  &--on:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

/* 内容区：顶部避开 fixed 顶栏（顶栏高 = 壳层顶栏变量 + 安全区），底部预留
   固定区实测高度（编辑器展开时同步变大，--pd-bottom-h 由脚本测量注入）；
   列方向 flex 让日报倾向等 align-self 子项与根容器行为一致 */
.pd-m-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: calc(var(--layout-header-h, 44px) + 10px + env(safe-area-inset-top, 0px)) 16px
    calc(var(--nova-mobile-nav-h, 0px) + 24px + env(safe-area-inset-bottom, 0px));
  /* 正文图集通栏出血（与分区线 -16px 同规格），图贴住屏幕两缘 */
  --md-gallery-bleed: 16px;
}

/* 大屏手机/小平板（移动分支渲染的宽度区间）：正文限宽居中，避免一行拉满难读 */
@media (min-width: 600px) and (max-width: 768px) {
  .pd-m-body {
    max-width: 42rem;
    margin-inline: auto;
  }
}

/* 标题：正文级粗体（对齐主流社区移动端规格，22px 大标题在窄屏压迫感过强） */
.pd-m-titlewrap {
  margin: 2px 0 10px;
}

.pd-m-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

/* 私密徽标：主色系小胶囊 */
.pd-m-private-badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 8px;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

/* 元信息：发布时间 12px 灰字 */
.pd-m-time {
  margin-top: 14px;
  font-size: 12px;
  color: var(--color-text-muted);
}

/* 帖子操作：统计与按钮同一行，移动端自动换行，不再堆叠多条分割线 */
.pd-m-audio {
  display: flex;
  margin-top: 12px;
}

.pd-m-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
  margin-top: 16px;
  padding: 12px 0;
}

.pd-m-actions__buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.pd-m-actions :deep(.basic-info__stats-group) {
  gap: 14px;
}

.pd-m-actions :deep(.basic-info__stat) {
  font-size: 13px;
}

.pd-m-actions__buttons :deep(.coin-throw__coin) {
  width: 15px;
  height: 15px;
}

.pd-m-action,
.pd-m-actions__buttons :deep(.watch-link),
.pd-m-actions__buttons :deep(.vote-link),
.pd-m-actions__buttons :deep(.coin-throw) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.pd-m-action:hover,
.pd-m-actions__buttons :deep(.watch-link:hover),
.pd-m-actions__buttons :deep(.vote-link:hover),
.pd-m-actions__buttons :deep(.coin-throw:hover) {
  background: transparent;
  color: var(--accent);
}

/* 根评论入口：正常输入框外观，点击后在下方展开编辑器 */
.pd-root-comment {
  display: block;
  margin-top: 8px;
  padding: 0;
  border: 0;
}

.pd-root-comment__trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  padding: 12px 14px;
  border: 1px solid var(--color-border-strong);
  border-radius: 10px;
  background: var(--color-card);
  color: var(--color-text-muted);
  font: inherit;
  font-size: 14px;
  font-weight: 400;
  text-align: left;
  cursor: text;
}

.pd-root-comment__trigger:hover {
  border-color: var(--accent);
  background: var(--color-card);
  color: var(--color-text-secondary);
}

.pd-root-comment > span {
  display: none;
}

.pd-root-comment__trigger:hover {
  color: var(--color-text);
}

.pd-root-comment > span {
  color: var(--color-text-muted);
  font-size: 12px;
}

/* 评论区：通栏分割线 + 「共 N 条评论」标题行 */
.comment-panel.pd-m-comments {
  margin: 14px -16px 0;
  padding: 12px 16px 0;
  border-top: 1px solid var(--color-hr);
}

.pd-m-comments .comment-panel__header {
  margin: 0;
}

/* 底部固定区：评论编辑器 + 操作条；--pd-kb-inset 为键盘抬升量（视觉视口实测） */
.pd-m-bottom {
  position: fixed;
  right: 0;
  bottom: calc(var(--nova-mobile-nav-h, 0px) + var(--pd-kb-inset, 0px));
  left: 0;
  z-index: 1300;
  box-sizing: border-box;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--color-card);
  border-top: 1px solid var(--color-hr);
  transition: opacity 0.18s ease;
}

/* 楼层内联回复编辑器聚焦时让位：键盘已占屏，固定条再抬升会双重遮挡聚焦框 */
.pd-m-bottom--yield {
  opacity: 0;
  pointer-events: none;
}

/* 评论编辑器：手机端放在评论列表下方的文档流里，向下展开 */
.pd-m-inline-compose {
  margin-top: 10px;
  padding: 0 0 20px;
  scroll-margin-top: calc(var(--layout-header-h, 44px) + 16px);
  scroll-margin-bottom: calc(var(--nova-mobile-nav-h, 72px) + 24px);
}

/* 操作条：左「说点什么…」pill + 右 点赞/评论数 */
.pd-m-actionbar {
  display: flex;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  padding: 10px 16px;
}

/* 「说点什么…」pill：点击展开评论编辑器 */
.pd-m-actionbar__pill {
  display: inline-flex;
  align-items: center;
  flex: 1 1 auto;
  gap: 8px;
  height: auto;
  margin: 0;
  min-width: 0;
  padding: 4px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: transparent;
    color: var(--color-text);
  }
}

/* 右侧统计：点赞（可点）+ 评论数 */
.pd-m-actionbar__stats {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  min-width: 0;

  :deep(.basic-info) {
    width: auto;
  }

  :deep(.basic-info__stats) {
    margin: 0;
    padding: 0;
    border: none;
  }

  :deep(.basic-info__stats-group) {
    justify-content: flex-end;
    gap: 12px;
  }

  :deep(.basic-info__icon) {
    width: 18px;
    height: 18px;
    /* BasicInfo 默认把统计图标涂主色蓝，底栏整排蓝图标主色密度过高；
       中性化与信息流卡片脚部一致（!important 压其 scoped 平级规则，先例见 comment-ui.scss） */
    color: var(--color-text-secondary) !important;
  }

  /* 点赞命中仍走点缀红（上条中性化会连 liked 一起压，这里捞回） */
  :deep(.basic-info__stat--liked .basic-info__icon) {
    color: var(--color-like) !important;
  }

  :deep(.basic-info__stat) {
    font-size: 13px;
  }
}

/* 桌面端正常详情页：不做遮罩浮窗，顶栏、正文、评论和操作条都在文档流里 */
.post-detail-page--desktop {
  width: min(960px, 100%);
  max-width: 960px;
  min-height: 0;
  margin: 0 auto;
  padding: 0;
  background: transparent;
}

.post-detail-page--desktop .pd-m-topbar__back {
  display: none;
}

@media (max-width: 768px) {
  .post-detail-page--desktop .pd-m-topbar__back {
    display: inline-flex;
  }
}

.post-detail-page--desktop .pd-m-topbar {
  position: static;
  width: min(880px, 100%);
  height: 56px;
  margin: 0 auto;
  padding: 0;
  border-bottom: 1px solid var(--color-hr);
  background: transparent;
}

.post-detail-page--desktop .pd-m-body {
  width: min(880px, 100%);
  max-width: 760px;
  margin: 0 auto;
  padding: 24px 0 40px;
  --md-gallery-bleed: 0px;
}

.post-detail-page--desktop .pd-m-title {
  font-size: 26px;
}

.post-detail-page--desktop .pd-m-section,
.post-detail-page--desktop .pd-m-comments {
  margin-right: 0;
  margin-left: 0;
  padding-right: 0;
  padding-left: 0;
}

.post-detail-page--desktop .pd-m-bottom {
  position: static;
  width: min(880px, 100%);
  margin: 0 auto 48px;
  padding: 0;
  border-top: 1px solid var(--color-hr);
  background: transparent;
}

.post-detail-page--desktop .pd-m-bottom--yield {
  opacity: 1;
  pointer-events: auto;
}

.post-detail-page--desktop .pd-m-actionbar {
  padding: 12px 0;
}

.post-detail-page--desktop .pd-m-inline-compose {
  margin-top: 20px;
  padding-top: 20px;
}

/* 触屏：顶栏收藏按钮、详情操作行（浏览 / 点赞 / 投币 / 收藏 / 分享 / 举报）与评论排序开关的点按面积。
   放在这里而不是 DetailCard.vue：操作行的 30px 基准就写在本文件的 scoped 块里，
   同特异性下必须排在它后面才能生效；子组件内部元素要用 :deep() 才命中。 */
@media (max-width: 768px) {
  .pd-m-topbar__save,
  .pd-m-action,
  .pd-m-actions__buttons :deep(.watch-link),
  .pd-m-actions__buttons :deep(.vote-link),
  .pd-m-actions__buttons :deep(.coin-throw),
  .sort-switch__option {
    min-height: 40px;
  }
}
</style>
