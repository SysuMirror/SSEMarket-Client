<script setup lang="ts">
import type { LotteryDetail } from '@/api/lottery/lottery'
import type { Comment } from '@/types/comment'

import type { Post } from '@/types/post'
import type { AssistPostData } from '@/api/assist'
import type { DigestPrefData } from '@/api/digestPref'
import type { Ref } from 'vue'
import { fetchAssistPost } from '@/api/assist'
import { getDigestPref } from '@/api/digestPref'
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import { consumeDetailCover, textCoverColorFor, useDetailCoverSnapshot, type DetailCoverSnapshot } from '@/composables/useDetailCover'
import { extractPostImages } from '@/utils/postImages'

import { getCommentsByPostID } from '@/api/browse/getComment'
import { getPostByID } from '@/api/browse/getPost'
import { sendComment } from '@/api/editPostAndComment/editComment'
import { getLotteryDetail } from '@/api/lottery/lottery'
import { likePost } from '@/api/SaveAndLike/SaveAndLike'
import BasicInfo from '@/components/BasicInfo.vue'
import DetailCard from '@/components/card/DetailCard.vue'
import PostWatchButton from '@/components/PostWatchButton.vue'
import VoteLink from '@/components/VoteLink.vue'
import CommentSortSwitch from '@/components/CommentSortSwitch.vue'
import { showImg } from '@/components/ImageShower'
import LotteryDetailBox from '@/components/LotteryDetailBox.vue'
import { showMsg } from '@/components/MessageBox'
import { isDigestPrefEnabled } from '@/config/digestPref'
import { useNewPostsStore } from '@/store/newPostsStore'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { strHandler } from '@/utils/strHandler'
import { setTitle } from '@/utils/title'

const { updatePost } = usePostStore()
const { removeNewPostId } = useNewPostsStore()

const CommentCard = defineAsyncComponent(() => import('@/components/card/CommentCard.vue'))
const MarkdownEditor = defineAsyncComponent(() => import('@/components/MarkdownEditor.vue'))
const AiPostDetailCard = defineAsyncComponent(() => import('@/components/ai-post-assist/AiPostDetailCard.vue'))
const DigestPrefModal = defineAsyncComponent(() => import('@/components/DigestPrefModal.vue'))

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

// PC 端帖子详情一律以弹层展示（分享直链同样生效）；移动端保持普通页面
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const isOverlay = computed(() => isPC.value)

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

// ===== 封面展开动效（FLIP）：点卡片时捕获的封面从原位展开到弹层媒体区 =====
const coverGhost = ref<DetailCoverSnapshot | null>(null)
const coverGhostStyle = ref<Record<string, string>>({})
const coverGhostMoving = ref(false)
const coverGhostFading = ref(false)
const coverRevealed = ref(false)
const lastSnapshot = useDetailCoverSnapshot()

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

let introCancelled = false

/** 轮询等待元素出现（帖子接口返回后媒体区才渲染）。
 *  用 setInterval 而非 rAF：rAF 在非前台标签页会被暂停，动效链路会卡死 */
function waitForSelector(selector: string, timeoutMs = 4000): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const tick = () => {
      if (introCancelled) {
        clearInterval(timer)
        resolve(null)
        return
      }
      const el = document.querySelector(selector)
      if (el) {
        clearInterval(timer)
        resolve(el as HTMLElement)
        return
      }
      if (performance.now() - introStart > timeoutMs) {
        clearInterval(timer)
        resolve(null)
        return
      }
    }
    const timer = window.setInterval(tick, 60)
  })
}

let introStart = 0

async function runCoverIntro() {
  introStart = performance.now()
  const snap = consumeDetailCover()
  if (snap && isOverlay.value) {
    // 幽灵封面先停在卡片原位（等待期间用户感知的是"封面还在原地"）
    coverGhost.value = snap
    coverGhostStyle.value = {
      left: `${snap.x}px`,
      top: `${snap.y}px`,
      width: `${snap.width}px`,
      height: `${snap.height}px`,
      borderRadius: `${snap.radius}px`,
    }
  }
  // 等媒体区出现（post 接口返回后渲染），再飞过去
  const target = await waitForSelector('[data-overlay-cover]')
  if (coverGhost.value && target && isOverlay.value) {
    const rect = target.getBoundingClientRect()
    coverGhostMoving.value = true
    coverGhostStyle.value = {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      borderRadius: '12px',
    }
    window.setTimeout(() => {
      coverRevealed.value = true
      coverGhostFading.value = true
      window.setTimeout(() => {
        coverGhost.value = null
        coverGhostFading.value = false
      }, 220)
    }, 360)
  }
  else {
    coverGhost.value = null
    coverRevealed.value = true
  }
}

const post = ref<Post>()
const comments = ref<Comment[]>([])
const lottery = ref<LotteryDetail | null>(null)
const aiAssistData = ref<AssistPostData | null>(null)
const digestBtnVisible = ref(false)
const digestPrefData = ref<DigestPrefData | null>(null)
const showDigestPrefModal = ref(false)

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
  if (isOverlay.value) {
    nextTick(() => runCoverIntro())
  }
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
  introCancelled = true
  window.removeEventListener('keydown', onOverlayKeydown)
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
      <!-- 封面展开动效的幽灵层：从卡片原位飞向弹层媒体区 -->
      <div
        v-if="coverGhost"
        class="cover-ghost"
        :class="{
          'cover-ghost--moving': coverGhostMoving,
          'cover-ghost--fading': coverGhostFading,
          'cover-ghost--pastel': !coverGhost.src,
        }"
        :style="{ ...coverGhostStyle, background: coverGhost.pastel ?? 'var(--color-tag-bg)' }"
      >
        <img v-if="coverGhost.src" :src="coverGhost.src" class="cover-ghost__img" alt="">
        <template v-else>
          <Icon icon="tabler:quote-filled" width="40" height="40" class="overlay-media-quote" aria-hidden="true" />
          <h3 class="overlay-media-title">{{ coverGhost.title }}</h3>
        </template>
      </div>
      <div
        class="post-detail-page"
        :class="{ 'post-detail-page--overlay': isOverlay }"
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
              :class="{
                'overlay-media-frame--pastel': !overlayCoverSrc,
                'overlay-media-frame--ready': coverRevealed,
              }"
              :style="!overlayCoverSrc ? { background: overlayCoverPastel } : undefined"
            >
              <img v-if="overlayCoverSrc" :src="overlayCoverSrc" class="overlay-media-img" alt="">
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
          <DetailCard
            v-if="post"
            :post="post"
            @info-change="infoChange"
            @watch-change="(w) => { if (post) post.IsWatched = w }"
          />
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

/* 弹层媒体区：封面/文字帖浅彩块，等 FLIP 幽灵落位后才显形 */
.post-detail-overlay__cover {
  margin: 0 0 18px;
  border-radius: 12px;
  overflow: hidden;
  opacity: 0;
  transform: translateZ(0);
  transition: opacity 0.18s ease;
}

.post-detail-overlay__cover--ready {
  opacity: 1;
}

.post-detail-overlay__cover-img {
  width: 100%;
  max-height: min(58vh, 560px);
  object-fit: cover;
  display: block;
}

.post-detail-overlay__cover-pastel {
  box-sizing: border-box;
  height: min(52vh, 460px);
  padding: 26px 28px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  color: var(--color-text);

  h3 {
    margin: 0;
    font-size: 22px;
    line-height: 1.55;
    font-weight: 600;
    display: -webkit-box;
    -webkit-line-clamp: 5;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
}

.post-detail-overlay__cover-quote {
  opacity: 0.3;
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

/* 幽灵的文字帖形态：引号 + 标题居中，与媒体区渲染一致 */
.cover-ghost--pastel .overlay-media-quote {
  opacity: 0.3;
}

.cover-ghost--pastel .overlay-media-title {
  margin: 0;
  font-size: 24px;
  line-height: 1.7;
  font-weight: 600;
  text-align: center;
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
}

.overlay-media-frame--ready {
  opacity: 1;
}

/* 与首页卡片封面同款 cover 裁切：FLIP 落定零跳变（看全图走详情内图片灯箱） */
.overlay-media-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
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
  transition: background 0.15s ease, color 0.15s ease;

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

/* 普通页面（含移动端）：去卡片化，白底铺满、正文直出（对齐移动端笔记页） */
.post-detail-page:not(.post-detail-page--overlay) :deep(.detail-card) {
  margin: 0;
  padding: 8px 4px;
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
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
</style>
