<script setup lang="ts">
import type { Ref } from 'vue'
import type { AssistPostData } from '@/api/assist'

import type { DigestPrefData } from '@/api/digestPref'
import type { LotteryDetail } from '@/api/lottery/lottery'
import type { Comment } from '@/types/comment'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchAssistPost } from '@/api/assist'
import { getCommentsByPostID } from '@/api/browse/getComment'
import { getPostByID } from '@/api/browse/getPost'
import { getDigestPref } from '@/api/digestPref'

import { sendComment } from '@/api/editPostAndComment/editComment'
import { getLotteryDetail } from '@/api/lottery/lottery'
import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import BasicInfo from '@/components/BasicInfo.vue'
import DetailCard from '@/components/card/DetailCard.vue'
import CommentSortSwitch from '@/components/CommentSortSwitch.vue'
import { showImg } from '@/components/ImageShower'
import LotteryDetailBox from '@/components/LotteryDetailBox.vue'
import MarkdownContainer from '@/components/MarkdownContainer.vue'
import { showMsg } from '@/components/MessageBox'
import PostWatchButton from '@/components/PostWatchButton.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import VoteLink from '@/components/VoteLink.vue'
import { consumeDetailCover, textCoverColorFor, type DetailCoverSnapshot } from '@/composables/useDetailCover'
import { isDigestPrefEnabled } from '@/config/digestPref'
import { useNewPostsStore } from '@/store/newPostsStore'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { extractPostImages } from '@/utils/postImages'
import { strHandler } from '@/utils/strHandler'
import { setTitle } from '@/utils/title'

const { updatePost } = usePostStore()
const { removeNewPostId } = useNewPostsStore()

const CommentCard = defineAsyncComponent(() => import('@/components/card/CommentCard.vue'))
const MarkdownEditor = defineAsyncComponent(() => import('@/components/MarkdownEditor.vue'))
const OldImages = defineAsyncComponent(() => import('@/components/OldImages.vue'))
const AiPostDetailCard = defineAsyncComponent(() => import('@/components/ai-post-assist/AiPostDetailCard.vue'))
const DigestPrefModal = defineAsyncComponent(() => import('@/components/DigestPrefModal.vue'))

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

// PC 端帖子详情一律以弹层展示（分享直链同样生效）；移动端保持普通页面
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const isOverlay = computed(() => isPC.value)
/** 移动端 = 非弹层分支：沉浸式详情页，顶部条/底部操作条由本页自备 */
const isMobile = computed(() => !isPC.value)

function closeOverlay() {
  const state = window.history.state as { back?: string } | null
  if (state?.back)
    router.back()
  else
    router.replace({ path: '/' })
}

function onOverlayKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOverlay.value)
    closeOverlay()
}

// 弹层底部「写评论」：pill 展开编辑器，提交后刷新评论列表并收起
const overlayCompose = ref(false)
const overlayComment = ref('')
const overlaySubmitting = ref(false)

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

/** 弹层媒体区封面：与瀑布流卡片同源提取（首图） */
const overlayCoverSrc = computed(() => {
  if (!post.value)
    return ''
  return extractPostImages(post.value, 1)[0] ?? ''
})

const overlayCoverPastel = computed(() => {
  if (!post.value || overlayCoverSrc.value)
    return undefined
  return textCoverColorFor(post.value.PostID)
})

/** 媒体图淡入：就绪前 img 透明、露媒体区底色，加载完成后淡入（弹窗打开时通常已命中缓存） */
const overlayImgEl = ref<HTMLImageElement | null>(null)
const overlayImgLoaded = ref(false)

// 直链打开且图片已在缓存时 img 可能挂载即 complete、不再触发 load，挂载后补一次就绪同步
watch(overlayImgEl, (el) => {
  if (el?.complete && el.naturalWidth > 0)
    overlayImgLoaded.value = true
})

// 路由参数变化复用弹层实例换帖时重置，让新封面重新淡入
watch(overlayCoverSrc, () => {
  overlayImgLoaded.value = false
})

/**
 * 封面入场：有卡片快照时走 FLIP（幽灵从卡片原位飞向媒体框，落定交叉淡入）；
 * 直链/刷新打开无快照则直接显形。媒体框默认透明，显形由 --ready 控制。
 */
const overlayReady = ref(false)

interface CoverGhostState extends DetailCoverSnapshot {
  phase: 'idle' | 'moving' | 'fading'
  toX: number
  toY: number
  toW: number
  toH: number
}

const coverGhost = ref<CoverGhostState | null>(null)

const coverGhostStyle = computed(() => {
  const g = coverGhost.value
  if (!g)
    return {}
  const idle = g.phase === 'idle'
  return {
    left: `${idle ? g.x : g.toX}px`,
    top: `${idle ? g.y : g.toY}px`,
    width: `${idle ? g.width : g.toW}px`,
    height: `${idle ? g.height : g.toH}px`,
    borderRadius: `${idle ? g.radius : 0}px`,
  }
})

/** 轮询等待媒体框渲染（post 返回后才有），拿到落定矩形 */
function waitForOverlayCover(): Promise<DOMRect | null> {
  return new Promise((resolve) => {
    const started = Date.now()
    const timer = window.setInterval(() => {
      const el = document.querySelector('[data-overlay-cover]')
      if (el) {
        window.clearInterval(timer)
        resolve(el.getBoundingClientRect())
      }
      else if (Date.now() - started > 2500) {
        window.clearInterval(timer)
        resolve(null)
      }
    }, 60)
  })
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()))
}

async function runCoverIntro() {
  const snap = consumeDetailCover()
  if (!snap || !isOverlay.value) {
    overlayReady.value = true
    return
  }
  coverGhost.value = { ...snap, phase: 'idle', toX: snap.x, toY: snap.y, toW: snap.width, toH: snap.height }
  const target = await waitForOverlayCover()
  if (!target || !coverGhost.value) {
    coverGhost.value = null
    overlayReady.value = true
    return
  }
  // 双帧确保幽灵按起始位置绘制完成，再触发位移动画
  await nextFrame()
  await nextFrame()
  if (!coverGhost.value) {
    overlayReady.value = true
    return
  }
  coverGhost.value = { ...coverGhost.value, phase: 'moving', toX: target.left, toY: target.top, toW: target.width, toH: target.height }
  window.setTimeout(() => {
    overlayReady.value = true
    if (coverGhost.value) {
      coverGhost.value = { ...coverGhost.value, phase: 'fading' }
      window.setTimeout(() => {
        coverGhost.value = null
      }, 220)
    }
  }, 340)
}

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

async function commentHandler() {
  if (!post.value)
    return
  overlayCompose.value = false
  await getCommentList()
  let len = 0
  for (const comment of comments.value) {
    if (comment.SubComments)
      len += comment.SubComments.length
    len += 1
  }
  post.value.Comment = len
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

onMounted(async () => {
  window.addEventListener('keydown', onOverlayKeydown)
  window.visualViewport?.addEventListener('resize', syncKeyboardInset)
  window.visualViewport?.addEventListener('scroll', syncKeyboardInset)
  void runCoverIntro()
  try {
    const ID = Number(route.params.id)
    const curPost = await getPostByID(ID, userInfo.phone)
    post.value = curPost as Post
    setTitle(post.value.Title)
    // 加载 AI 回答留底（只读，不生成；与评论/抽奖并行加载，静默失败）
    void resolveAssistForPost(post.value)
    // 白名单用户拉取日报倾向状态（决定「调整日报倾向」按钮可见性；静默失败）
    void refreshDigestPref()
    await getCommentList()
    await loadLottery()
    removeNewPostId(ID)
  }
  catch (e) {
    showMsg(`获取帖子失败: ${e}`)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onOverlayKeydown)
  window.visualViewport?.removeEventListener('resize', syncKeyboardInset)
  window.visualViewport?.removeEventListener('scroll', syncKeyboardInset)
})
</script>

<template>
  <Teleport to="body" :disabled="!isOverlay">
    <div :class="{ 'post-detail-overlay': isOverlay }" @click.self="isOverlay && closeOverlay()">
      <button
        v-if="isOverlay"
        type="button"
        class="post-detail-overlay__close"
        aria-label="关闭"
        @click="closeOverlay"
      >
        <Icon icon="tabler:x" width="20" height="20" aria-hidden="true" />
      </button>
      <!-- FLIP 幽灵层：从卡片原位飞向媒体框，落定后交叉淡入交还真实封面 -->
      <div
        v-if="coverGhost"
        class="cover-ghost"
        :class="{ 'cover-ghost--moving': coverGhost.phase === 'moving', 'cover-ghost--fading': coverGhost.phase === 'fading' }"
        :style="coverGhostStyle"
      >
        <img v-if="coverGhost.src" :src="coverGhost.src" class="cover-ghost__img" alt="">
        <div v-else class="cover-ghost__pastel" :style="{ background: coverGhost.pastel }">
          <Icon icon="tabler:quote-filled" width="22" height="22" aria-hidden="true" />
          <p>{{ coverGhost.title }}</p>
        </div>
      </div>
      <div
        class="post-detail-page"
        :class="{ 'post-detail-page--overlay': isOverlay, 'post-detail-page--mobile': isMobile }"
        @click="clickHandler"
        @comment-handle="commentHandler"
      >
        <template v-if="isOverlay">
          <!-- 弹层双栏：左媒体铺满，右信息（作者/操作/正文/评论）+ 底部数据条 -->
          <div class="post-detail-overlay__media">
            <div
              v-if="post"
              data-overlay-cover
              class="overlay-media-frame"
              :class="{ 'overlay-media-frame--pastel': !overlayCoverSrc, 'overlay-media-frame--ready': overlayReady }"
              :style="!overlayCoverSrc ? { background: overlayCoverPastel } : undefined"
            >
              <img
                v-if="overlayCoverSrc"
                ref="overlayImgEl"
                :src="overlayCoverSrc"
                class="overlay-media-img"
                :class="{ 'overlay-media-img--loaded': overlayImgLoaded }"
                alt=""
                @load="overlayImgLoaded = true"
              >
              <template v-else>
                <Icon icon="tabler:quote-filled" width="40" height="40" class="overlay-media-quote" aria-hidden="true" />
                <h3 class="overlay-media-title">
                  {{ post.Title || '' }}
                </h3>
              </template>
            </div>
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
              <MarkdownEditor
                v-model="overlayComment"
                compact
                placeholder="写下你的评论…（@昵称+空格 可通知对方）"
                :submit-busy="overlaySubmitting"
                @send="submitOverlayComment"
              />
            </div>
            <footer v-if="post" class="post-detail-overlay__actionbar">
              <button
                type="button"
                class="post-detail-overlay__comment-pill"
                @click="overlayCompose = !overlayCompose"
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
        </template>
        <template v-else>
          <!-- 移动端沉浸页：本页自备顶部条 / 内容区 / 底部操作条（安全区自行让位） -->
          <header class="pd-m-topbar">
            <button
              type="button"
              class="pd-m-topbar__back"
              aria-label="返回"
              @click="closeOverlay"
            >
              <Icon icon="tabler:chevron-left" width="22" height="22" aria-hidden="true" />
            </button>
            <div class="pd-m-topbar__author">
              <UserAvatar
                v-if="post"
                :src="post.UserAvatar"
                :user-id="profileOwnerId"
                :user-identity="post.UserIdentity"
                :user-name="post.UserName"
                :user-score="!post.IsAnonymous ? post.UserScore : 0"
              />
            </div>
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
                width="15"
                height="15"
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
              open-links-in-new-tab
              :extra-mention-users="extraMentionUsers"
            />
            <OldImages v-if="post.Photos" :photos="post.Photos" />
            <div class="pd-m-time">
              {{ postTimeText }}
            </div>
            <!-- 码住/投票胶囊行 -->
            <section class="pd-m-section">
              <div class="pd-m-quick">
                <PostWatchButton
                  :post-i-d="post.PostID"
                  :watched="!!post.IsWatched"
                  variant="prominent"
                  @watched-change="(w) => { if (post) post.IsWatched = w }"
                />
                <VoteLink :post-i-d="post.PostID" variant="prominent" />
              </div>
            </section>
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

          <!-- 底部固定区：评论编辑器（展开在操作条上方）+ 操作条；键盘弹起整体抬升 -->
          <div
            v-if="post"
            class="pd-m-bottom"
            :style="{ '--pd-kb-inset': `${keyboardInset}px` }"
          >
            <div v-if="overlayCompose" class="pd-m-compose">
              <MarkdownEditor
                v-model="overlayComment"
                compact
                placeholder="写下你的评论…（@昵称+空格 可通知对方）"
                :submit-busy="overlaySubmitting"
                @send="submitOverlayComment"
              />
            </div>
            <footer class="pd-m-actionbar">
              <button
                type="button"
                class="pd-m-actionbar__pill"
                @click="overlayCompose = !overlayCompose"
              >
                <Icon icon="tabler:pencil" width="16" height="16" aria-hidden="true" />
                说点什么…
              </button>
              <div class="pd-m-actionbar__stats">
                <BasicInfo
                  time=""
                  hide-time
                  layout="inline"
                  :comment="post.Comment"
                  :is-like="post.IsLiked"
                  :like="post.Like"
                  @like-change="likeFromBar"
                />
              </div>
            </footer>
          </div>
        </template>
        <DigestPrefModal
          v-if="showDigestPrefModal"
          :data="digestPrefData"
          @close="onPrefModalClose"
        />
      </div>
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
  background: rgba(0, 0, 0, 0.24);
  animation: overlay-fade 0.2s ease;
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

/* 双类名提高权重：基础 .post-detail-page 规则在后方，需覆盖其列方向与宽度 */
.post-detail-page.post-detail-page--overlay {
  animation: overlay-pop 0.22s ease;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  width: min(1120px, 96vw);
  max-width: none;
  height: 92vh;
  margin: auto;
  padding: 0;
  overflow: hidden;
  background: var(--color-card);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-float);
}

/* FLIP 幽灵层：钉在视口坐标上，落位后交还真实封面 */
.cover-ghost {
  position: fixed;
  z-index: 2700;
  overflow: hidden;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.cover-ghost--fading {
  opacity: 0;
}

.cover-ghost--moving {
  transition:
    left 0.32s cubic-bezier(0.2, 0.7, 0.3, 1),
    top 0.32s cubic-bezier(0.2, 0.7, 0.3, 1),
    width 0.32s cubic-bezier(0.2, 0.7, 0.3, 1),
    height 0.32s cubic-bezier(0.2, 0.7, 0.3, 1),
    border-radius 0.32s cubic-bezier(0.2, 0.7, 0.3, 1);
}

.cover-ghost__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* 幽灵文字帖排版：色块底 + 引号 + 标题缩略，落定后由真实内容交叉淡入接管 */
.cover-ghost__pastel {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  color: var(--color-text);

  svg {
    opacity: 0.3;
  }

  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.55;
    font-weight: 600;
    display: -webkit-box;
    -webkit-line-clamp: 6;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
}

/* 弹层左栏：媒体铺满（图片 contain 居中，文字帖浅彩图形满铺） */
.post-detail-overlay__media {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-tag-bg);
  overflow: hidden;
}

.overlay-media-frame {
  position: relative;
  height: min(100%, 86vh);
  aspect-ratio: 3 / 4;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  overflow: hidden;
  opacity: 0;
  transform: translateZ(0);
  transition: opacity 0.24s ease;
}

.overlay-media-frame--ready {
  opacity: 1;
}

/* 与首页卡片封面同款 cover 裁切：FLIP 落定零跳变（看全图走详情内图片灯箱）。
   图片就绪前透明露媒体区底色，加载完成后淡入，避免直链打开时突兀闪现 */
.overlay-media-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.overlay-media-img--loaded {
  opacity: 1;
}

/* 文字帖排版：与卡片 note-card__text-cover 同款（引号左上/标题左对齐/短横线右下） */
.overlay-media-frame--pastel {
  padding: 44px 40px;
  align-items: flex-start;
  gap: 14px;
  color: var(--color-text);
}

.overlay-media-quote {
  position: absolute;
  top: 24px;
  left: 24px;
  opacity: 0.3;
}

.overlay-media-title {
  margin: 0;
  max-width: 100%;
  font-size: 17px;
  line-height: 1.6;
  font-weight: 600;
  text-align: left;
  display: -webkit-box;
  -webkit-line-clamp: 8;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.overlay-media-mark {
  position: absolute;
  right: 28px;
  bottom: 20px;
  width: 26px;
  height: 3px;
  border-radius: 2px;
  background: rgba(0, 0, 0, 0.22);
}

/* 弹层右栏：信息流 + 评论一体滚动，底部数据条钉住 */
.post-detail-overlay__aside {
  flex: 0 0 420px;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--color-border);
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
  height: 40px;
  margin: 0;
  max-width: 420px;
  padding: 0 16px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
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

@media screen and (max-width: 1100px) {
  .post-detail-page.post-detail-page--overlay {
    width: 98vw;
  }

  .post-detail-overlay__aside {
    flex-basis: 320px;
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

/* 计数：中性小胶囊，弱于标题 */
.comment-panel__count {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 9px;
  vertical-align: 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  background: var(--color-tag-bg);
  border-radius: var(--radius-full);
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

/* 圆形返回钮：有历史则 back，否则回首页（复用 closeOverlay 兜底） */
.pd-m-topbar__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 32px;
  min-width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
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
    width: auto;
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

/* 内容区：负外边距破出 .content 的 12px 侧留白通铺，内文统一 16px；
   底部 padding 预留固定操作条高度，防最后楼层被盖；列方向 flex 让
   日报倾向等 align-self 子项与根容器行为一致 */
.pd-m-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  box-sizing: border-box;
  width: calc(100% + 24px);
  max-width: none;
  margin: 0 -12px;
  padding: calc(8px + env(safe-area-inset-top, 0px)) 16px calc(88px + env(safe-area-inset-bottom, 0px));
}

/* 标题：22px/800 重字重 */
.pd-m-titlewrap {
  margin: 2px 0 10px;
}

.pd-m-title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.4;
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

/* 分区：通栏发丝分割线，内边距与正文 16px 对齐 */
.pd-m-section {
  margin: 14px -16px 0;
  padding: 12px 16px 2px;
  border-top: 1px solid var(--color-hr);
}

/* 码住/投票胶囊行 */
.pd-m-quick {
  display: flex;
  align-items: center;
  gap: 10px;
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
  bottom: var(--pd-kb-inset, 0px);
  left: 0;
  z-index: 1300;
  box-sizing: border-box;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--color-card);
  border-top: 1px solid var(--color-hr);
}

/* 评论编辑器：展开时位于操作条正上方 */
.pd-m-compose {
  box-sizing: border-box;
  padding: 10px 16px 0;
  background: var(--color-card);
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
  height: 40px;
  margin: 0;
  min-width: 0;
  padding: 0 16px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: left;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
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
  }

  :deep(.basic-info__stat) {
    font-size: 13px;
  }
}
</style>
