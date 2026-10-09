<script setup lang="ts">
import type { LotteryDetail } from '@/api/lottery/lottery'
import type { Comment } from '@/types/comment'

import type { Post } from '@/types/post'
import type { AssistPostData } from '@/api/assist'
import type { DigestPrefData } from '@/api/digestPref'
import type { Ref } from 'vue'
import { fetchAssistPost } from '@/api/assist'
import { getDigestPref } from '@/api/digestPref'
import { computed, defineAsyncComponent, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'

import { getCommentsByPostID } from '@/api/browse/getComment'
import { getPostByID } from '@/api/browse/getPost'
import { getLotteryDetail } from '@/api/lottery/lottery'
import DetailCard from '@/components/card/DetailCard.vue'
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
const AiPostDetailCard = defineAsyncComponent(() => import('@/components/ai-post-assist/AiPostDetailCard.vue'))
const DigestPrefModal = defineAsyncComponent(() => import('@/components/DigestPrefModal.vue'))

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

// PC 端信息流点入时以弹层展示（路由带 ?overlay=1），移动端与直链保持普通页面
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const isOverlay = computed(() => isPC.value && route.query.overlay === '1')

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
      <div
        class="post-detail-page"
        :class="{ 'post-detail-page--overlay': isOverlay }"
        @click="clickHandler"
        @comment-handle="commentHandler"
      >
        <template v-if="isOverlay">
          <!-- 弹层双栏：左正文与附属卡，右评论面板（对齐主流社区 PC 弹层） -->
          <div class="post-detail-overlay__main">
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
          </div>
          <aside class="post-detail-overlay__aside">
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

/* 弹层左栏：正文与附属卡，独立滚动 */
.post-detail-overlay__main {
  flex: 1 1 auto;
  min-width: 0;
  box-sizing: border-box;
  padding: 24px 28px 40px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* 弹层右栏：评论面板，独立滚动、表头吸顶 */
.post-detail-overlay__aside {
  flex: 0 0 380px;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--color-border);
  overflow: hidden;

  .comment-panel {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    margin: 0;
    padding: 14px 18px 24px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .comment-panel__header {
    position: sticky;
    top: 0;
    z-index: 1;
    margin: 0 0 8px;
    padding: 4px 0 8px;
    background: var(--color-card);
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
