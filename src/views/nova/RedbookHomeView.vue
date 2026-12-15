<script setup lang="ts">
import type { Ref } from 'vue'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import { showImg } from '@/components/ImageShower'
import PostActionMenu from '@/components/nova/PostActionMenu.vue'
import PostCoinButton from '@/components/nova/PostCoinButton.vue'
import PostLikeButton from '@/components/nova/PostLikeButton.vue'
import PostManageMenu from '@/components/nova/PostManageMenu.vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'
import { coverSummaryFor, requestCoverSummary, resetCoverSummaryBudget } from '@/composables/useCoverSummary'
import { distributeIntoColumns, useWaterfallColumns } from '@/composables/useWaterfall'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelNameHandler, levelToneHandler } from '@/utils/level'
import { extractPostImages, stripPostImageMarkup } from '@/utils/postImages'

type FeedTab = 'latest' | 'hot' | 'featured'

const router = useRouter()
const { userInfo } = useUserStore()
const { isBlocked } = useBlockedUsers()
const { setRecommendationFeedActive, seedHomePosts } = useNewPostsStore()
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const PAGE_SIZE = 15
const activeTab = ref<FeedTab>('latest')
const posts = ref<Post[]>([])
const pinned = ref<Post[]>([])
const offset = ref(0)
const loading = ref(false)
const loaded = ref(false)
const hasMore = ref(false)
const error = ref('')
const loadMoreError = ref('')
const feedMode = ref<'time' | 'recommend'>('time')
let requestSeq = 0
const gridEl = ref<HTMLElement | null>(null)
const loadMoreEl = ref<HTMLElement | null>(null)
const failedCovers = ref<Set<number>>(new Set())
let observer: IntersectionObserver | null = null
let loadMoreObserver: IntersectionObserver | null = null

const REDBOOK_COLUMN_THRESHOLDS: ReadonlyArray<readonly [number, number]> = [[1120, 4], [800, 3], [0, 2]]
const columnCount = useWaterfallColumns(gridEl, REDBOOK_COLUMN_THRESHOLDS)
const allPosts = computed(() => [...pinned.value, ...posts.value])
/** 展示用列表：屏蔽掉的用户不再出现 */
const visiblePosts = computed(() => allPosts.value.filter(post => !isBlocked(post.UserID)))
const tabs: { key: FeedTab, label: string }[] = [
  { key: 'latest', label: '最新' },
  { key: 'hot', label: '热门' },
  { key: 'featured', label: '精华' },
]

async function loadFeed(reset = true) {
  if (!reset && loading.value)
    return
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  loadMoreError.value = ''
  const requestOffset = reset ? 0 : offset.value
  try {
    const result = await getPosts({
      limit: PAGE_SIZE,
      offset: requestOffset,
      partition: activeTab.value === 'featured' ? '精华帖' : '主页',
      searchsort: 'home',
      searchinfo: '',
      userTelephone: userInfo.phone,
      tag: '',
      orderBy: activeTab.value === 'hot' ? 'like_desc' : 'time_desc',
    })
    if (seq !== requestSeq)
      return
    feedMode.value = result.feedMode === 'recommend' ? 'recommend' : 'time'
    if (reset) {
      resetCoverSummaryBudget()
      pinned.value = activeTab.value === 'featured' ? [] : result.pinned
      posts.value = result.posts
      offset.value = 0
    }
    else {
      posts.value.push(...result.posts)
    }
    offset.value += result.posts.length
    hasMore.value = result.posts.length >= PAGE_SIZE
    loaded.value = true
    // 「最新」时间序的正常帖与新帖轮询口径一致：首屏结果直接播种轮询基线，省掉一次重复请求
    if (reset && activeTab.value === 'latest')
      seedHomePosts(result.posts.map(post => post.PostID), result.total)
  }
  catch (cause) {
    if (seq !== requestSeq)
      return
    console.error('[redbook] load feed failed', cause)
    if (reset)
      error.value = '内容加载失败，请稍后重试。'
    else
      loadMoreError.value = '加载失败，点击重试'
  }
  finally {
    if (seq === requestSeq)
      loading.value = false
  }
}

function retryLoadMore() {
  loadMoreError.value = ''
  void loadFeed(false)
}

function selectTab(tab: FeedTab) {
  if (activeTab.value === tab)
    return
  activeTab.value = tab
  void loadFeed(true)
}

function authorLevelOf(post: Post): string {
  if (post.IsAnonymous)
    return ''
  const score = post.UserScore || 0
  const customTitle = (post.UserTitle || '').trim()
  if (score >= 5000 && customTitle)
    return customTitle
  return levelNameHandler(score)
}

interface CardMeta {
  images: string[]
  cover: string
  excerpt: string
  /** 纯文字封面的本地兜底短句（接口概括没回来时用） */
  coverText: string
  /** 清洗后的正文，用于申请 AI 概括 */
  plain: string
  avatar: string
  author: string
  level: string
  levelTone: string
}

/**
 * 卡片派生数据（图片提取、正文清洗等）只随帖子列表变化算一次：
 * 模板里多次读取不再各自跑一遍正则。
 */
const cardMeta = computed(() => {
  const map = new Map<number, CardMeta>()
  for (const post of allPosts.value) {
    const images = extractPostImages(post, 9)
    const excerpt = stripPostImageMarkup(post.Content || '')
      .replace(/!?\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]\([^)]*$/gm, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[#>*_`~-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const text = excerpt || post.Title
    map.set(post.PostID, {
      images,
      cover: images[0] || '',
      excerpt,
      coverText: shortPhrase(text),
      plain: text,
      avatar: post.IsAnonymous ? defaultAvatarFor(0) : (post.UserAvatar || defaultAvatarFor(post.UserID || 0)),
      author: post.IsAnonymous ? '匿名同学' : post.UserName,
      level: authorLevelOf(post),
      levelTone: `lv-tone-${levelToneHandler(post.UserScore || 0)}`,
    })
  }
  return map
})

/** 纯文字封面的本地兜底短句：取正文第一句里第一个够长的分句，最多 14 个字 */
function shortPhrase(text: string): string {
  const first = text.split(/[。！？!?\n；;]/).map(part => part.trim()).find(Boolean) || text
  const clause = first.split(/[，,、：:]/).map(part => part.trim()).find(part => part.length >= 4) || first
  return clause.length > 14 ? `${clause.slice(0, 14)}…` : clause
}

/** 封面文字：优先小秋概括的 10 字短句，没有就用本地短句 */
function coverPhrase(post: Post): string {
  return coverSummaryFor(post.PostID) || metaOf(post).coverText
}

function metaOf(post: Post): CardMeta {
  return cardMeta.value.get(post.PostID)!
}

/** 估算卡片高度权重，用于把帖子分到最矮的一列 */
function redbookWeight(post: Post): number {
  const meta = metaOf(post)
  let weight = meta.images.length && meta.cover && !failedCovers.value.has(post.PostID) ? 4.4 : 3.4
  weight += Math.min(60, (post.Title || '').length) / 60
  weight += meta.excerpt ? Math.min(60, meta.excerpt.length) / 60 * 0.5 : 0
  return weight
}

const columns = computed(() => distributeIntoColumns(visiblePosts.value, columnCount.value, redbookWeight))
const skeletonColumns = computed(() => Array.from({ length: Math.max(2, columnCount.value) }, (_, index) => index))

function onCoverError(post: Post) {
  failedCovers.value = new Set([...failedCovers.value, post.PostID])
}

const coverPalettes = [
  ['#fff0f2', '#ffe1e6'],
  ['#eef5ff', '#dce9ff'],
  ['#edf8f2', '#dcefe5'],
  ['#fff7e8', '#f7e8c9'],
  ['#f3efff', '#e4dcfa'],
  ['#fff0e9', '#f6ddd2'],
  ['#ebf7f8', '#d8ecee'],
  ['#fdf0f8', '#f2ddeb'],
]

function coverColor(post: Post) {
  const id = Number(post.PostID)
  const seed = Number.isFinite(id) ? id : String(post.PostID).length
  const [from, to] = coverPalettes[seed % coverPalettes.length]
  return `linear-gradient(135deg, ${from}, ${to})`
}

/** 封面比例随帖子 ID 稳定变化，避免瀑布流变成整齐划一的卡片墙。 */
function coverAspect(post: Post) {
  const id = Number(post.PostID)
  const seed = Number.isFinite(id) ? id : String(post.PostID).length
  const ratios = ['3 / 3.8', '3 / 4', '3 / 4.2']
  return ratios[seed % ratios.length]
}

function compact(value: number) {
  if (value >= 10_000)
    return `${(value / 10_000).toFixed(1)}w`
  if (value >= 1_000)
    return `${(value / 1_000).toFixed(1)}k`
  return String(value || 0)
}

function openPost(post: Post) {
  router.push(`/postdetail/${post.PostID}`)
}

function openCover(post: Post) {
  const images = metaOf(post).images
  if (images.length)
    showImg(images, 0)
  else
    openPost(post)
}

function onDeleted(post: Post) {
  posts.value = posts.value.filter(item => item.PostID !== post.PostID)
  pinned.value = pinned.value.filter(item => item.PostID !== post.PostID)
  offset.value = Math.max(0, offset.value - 1)
}

function onPinChange() {
  void loadFeed(true)
}

function setupReveal() {
  if (!gridEl.value)
    return
  const cards = Array.from(gridEl.value.querySelectorAll<HTMLElement>('.redbook-card:not(.is-visible)'))
  if (!cards.length)
    return
  if (typeof IntersectionObserver === 'undefined') {
    cards.forEach(card => card.classList.add('is-visible'))
    return
  }
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries)
      entry.target.classList.toggle('is-visible', entry.isIntersecting)
  }, { threshold: 0.06, rootMargin: '0px 0px -30px' })
  cards.forEach(card => observer!.observe(card))
}

function setupLoadMore() {
  if (!loadMoreEl.value || typeof IntersectionObserver === 'undefined')
    return
  loadMoreObserver ??= new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting) && hasMore.value && !loading.value && !loadMoreError.value)
      void loadFeed(false)
  }, { rootMargin: '0px 0px 700px 0px', threshold: 0 })
  loadMoreObserver.observe(loadMoreEl.value)
}

// 只在列表本身变化（重置/追加）时重新挂观察器；不深度监听，
// 否则点赞等改动任意帖子的字段都会触发一次全列表 querySelectorAll。
// 纯文字帖申请 AI 概括（每次进入信息流有额度上限，命中缓存直接回填）
watch(allPosts, () => {
  for (const post of allPosts.value) {
    const meta = metaOf(post)
    if (!meta.images.length && meta.plain.length >= 12)
      requestCoverSummary(post.PostID, meta.plain)
  }
})

watch(allPosts, async () => {
  await nextTick()
  setupReveal()
  setupLoadMore()
})

watch(isPC, (pc) => {
  if (pc && !loaded.value) {
    void loadFeed(true).then(() => {
      setupReveal()
      setupLoadMore()
    })
  }
})

watch(feedMode, mode => setRecommendationFeedActive(mode === 'recommend'), { immediate: true })

onMounted(async () => {
  await loadFeed(true)
  setupReveal()
  setupLoadMore()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  loadMoreObserver?.disconnect()
})
</script>

<template>
  <div class="redbook-home">
    <header class="redbook-header">
      <div>
        <span class="redbook-header__eyebrow">发现集市</span>
        <h1>
          今天看点有意思的
          <span v-if="feedMode === 'recommend' && activeTab === 'latest'" class="redbook-recommend-badge">
            <Icon icon="tabler:sparkles" width="12" height="12" />
            为你推荐
          </span>
        </h1>
      </div>
      <div class="redbook-tabs" role="tablist" aria-label="内容排序">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="{ 'redbook-tabs__item--active': activeTab === tab.key }"
          :aria-selected="activeTab === tab.key"
          @click="selectTab(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>
    </header>

    <div v-if="error" class="redbook-state">
      {{ error }}
    </div>
    <div v-else-if="!loaded && !error" ref="gridEl" class="redbook-grid" aria-busy="true">
      <div v-for="ci in skeletonColumns" :key="ci" class="redbook-column">
        <div v-for="n in 2" :key="n" class="redbook-card redbook-card--skeleton">
          <span class="redbook-skeleton redbook-skeleton--cover" />
          <span class="redbook-skeleton" />
          <span class="redbook-skeleton redbook-skeleton--short" />
        </div>
      </div>
    </div>
    <div v-else-if="!visiblePosts.length" class="redbook-state">
      还没有内容，去发布第一条吧。
    </div>
    <div v-else ref="gridEl" class="redbook-grid">
      <div v-for="(column, ci) in columns" :key="ci" class="redbook-column">
        <article
          v-for="(post, rowIndex) in column"
          :key="post.PostID"
          class="redbook-card"
          :style="{ '--reveal-delay': `${Math.min(ci + rowIndex * columnCount, 8) * 40}ms` }"
          @click="openPost(post)"
        >
          <div
            class="redbook-card__cover"
            role="button"
            tabindex="0"
            :aria-label="metaOf(post).images.length ? '预览图片' : '打开帖子'"
            :style="{
              '--cover-aspect': coverAspect(post),
              'background': metaOf(post).cover && !failedCovers.has(post.PostID) ? undefined : coverColor(post),
            }"
            @click.stop="openCover(post)"
            @keydown.enter.stop="openCover(post)"
          >
            <img v-if="metaOf(post).cover && !failedCovers.has(post.PostID)" :src="metaOf(post).cover" :alt="post.Title" loading="lazy" @error="onCoverError(post)">
            <span v-else class="redbook-card__cover-text">
              <Icon icon="tabler:quote-filled" width="24" height="24" />
              <span>{{ coverPhrase(post) }}</span>
            </span>
            <span v-if="metaOf(post).images.length > 1" class="redbook-card__count">
              <Icon icon="tabler:stack-2" width="11" height="11" />{{ metaOf(post).images.length }}
            </span>
            <span v-if="post.IsPinned" class="redbook-card__pin"><Icon icon="tabler:pin-filled" width="11" height="11" />置顶</span>
          </div>
          <div class="redbook-card__body">
            <h2>{{ post.Title }}</h2>
            <p>{{ metaOf(post).excerpt || '点击查看这条讨论。' }}</p>
            <div class="redbook-card__author">
              <span class="redbook-card__avatar">
                <img :src="metaOf(post).avatar" :alt="metaOf(post).author" loading="lazy">
              </span>
              <span class="redbook-card__author-name">{{ metaOf(post).author }}</span>
              <span
                v-if="metaOf(post).level"
                class="redbook-card__level"
                :class="metaOf(post).levelTone"
              >{{ metaOf(post).level }}</span>
            </div>
            <div class="redbook-card__meta">
              <div class="redbook-card__stats">
                <span class="redbook-card__like redbook-card__browse">
                  <Icon icon="tabler:eye" width="13" height="13" />{{ compact(post.Browse) }}
                </span>
                <PostLikeButton :post="post" class="redbook-card__like" />
                <PostCoinButton :post="post" class="redbook-card__coin" />
              </div>
              <div class="redbook-card__save">
                <PostActionMenu
                  :post="post"
                  save-only
                  @pin-change="onPinChange"
                  @deleted="onDeleted"
                />
              </div>
            </div>
          </div>
          <PostManageMenu
            class="redbook-card__actions"
            :post="post"
            @pin-change="onPinChange"
            @deleted="onDeleted"
          />
        </article>
      </div>
    </div>

    <div ref="loadMoreEl" class="redbook-load-sentinel">
      <button v-if="loadMoreError" class="redbook-load-more" type="button" @click="retryLoadMore">
        加载失败，点击重试
      </button>
      <button v-else-if="hasMore" class="redbook-load-more" type="button" :disabled="loading" @click="loadFeed(false)">
        {{ loading ? '加载中…' : '加载更多' }}
      </button>
      <span v-else-if="loaded && posts.length">已经到底了</span>
    </div>
  </div>
</template>

<style scoped>
.redbook-home {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
}

.redbook-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 22px;
}

.redbook-header__eyebrow {
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.redbook-header h1 {
  margin: 7px 0 0;
  color: var(--color-text);
  font-family: 'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', serif;
  font-size: clamp(28px, 3.2vw, 40px);
  font-style: italic;
  font-weight: 700;
  letter-spacing: -0.03em;
  transform: skewX(-4deg);
  transform-origin: left center;
}

.redbook-recommend-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--accent);
  font-family: Inter, 'PingFang SC', sans-serif;
  font-size: 11px;
  font-style: normal;
  font-weight: 600;
  letter-spacing: 0;
  vertical-align: middle;
  transform: skewX(4deg);
}

.redbook-tabs {
  display: flex;
  gap: 16px;
}

.redbook-tabs button {
  padding: 6px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  font-size: 12px;
  font-weight: 700;
}

.redbook-tabs button.redbook-tabs__item--active {
  border-bottom-color: var(--accent);
  color: var(--color-text);
}

/* 瀑布流：按估算高度把帖子分进若干列，各列独立堆叠，不再按行对齐 */
.redbook-grid {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.redbook-column {
  display: flex;
  min-width: 0;
  flex: 1 1 0;
  flex-direction: column;
  gap: 16px;
}

.redbook-card {
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  overflow: hidden;
  margin-bottom: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: 14px;
  background: var(--color-card);
  cursor: pointer;
  transition:
    opacity 460ms cubic-bezier(0.2, 0.7, 0.2, 1),
    transform 460ms cubic-bezier(0.2, 0.7, 0.2, 1),
    background 160ms ease,
    border-color 160ms ease;
  opacity: 0;
  transform: translateY(14px);
  transition-delay: var(--reveal-delay, 0ms);
}

.redbook-card.is-visible {
  opacity: 1;
  transform: none;
}

.redbook-card:hover {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--color-card) 88%, var(--accent) 12%);
}

.redbook-card__cover {
  position: relative;
  display: grid;
  aspect-ratio: var(--cover-aspect, 4 / 3.6);
  place-items: center;
  overflow: hidden;
  background: var(--color-button-bg-secondary);
}

.redbook-card__cover img {
  position: relative;
  z-index: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

body.dark-mode .redbook-card__cover::after {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: rgba(0, 0, 0, 0.22);
  content: '';
  pointer-events: none;
}

body.dark-mode .redbook-card__cover > span {
  position: relative;
  z-index: 2;
}

.redbook-card__cover-text {
  display: flex;
  max-width: 84%;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  /* 浅色低饱和底配墨色文字（深色模式另有遮罩压暗底色，墨色依然可读） */
  color: #1f2329;
  font-size: clamp(16px, 1.6vw, 21px);
  font-weight: 800;
  line-height: 1.45;
  text-align: center;
  letter-spacing: -0.025em;
}

.redbook-card__cover-text svg {
  opacity: 0.28;
}

/* 多图计数放封面右下角：右上角留给卡片「更多」按钮，两者不再重叠 */
.redbook-card__count {
  position: absolute;
  right: 9px;
  bottom: 9px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 9px;
  font-weight: 700;
  backdrop-filter: blur(6px);
}

.redbook-card__pin {
  position: absolute;
  top: 9px;
  left: 9px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: #1f2329;
  font-size: 9px;
  font-weight: 700;
}

.redbook-card__body {
  position: relative;
  padding: 12px;
}

.redbook-card h2 {
  display: -webkit-box;
  overflow: hidden;
  margin: 0 0 6px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 650;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  /* 超长英文/URL 标题按字符断行，不再被卡片边缘直接裁掉 */
  overflow-wrap: anywhere;
}

.redbook-card p {
  display: -webkit-box;
  overflow: hidden;
  margin: 0 0 8px;
  color: var(--color-text-muted);
  font-size: 11px;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
}

.redbook-card__author {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  overflow: hidden;
  color: var(--color-text-secondary);
  font-size: 11px;
}

.redbook-card__meta {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 24px;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding-top: 6px;
  border-top: 1px solid var(--color-hr);
}

.redbook-card__meta > * {
  min-width: 0;
  flex: 0 0 auto;
}

.redbook-card__avatar {
  display: grid;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  place-items: center;
  overflow: hidden;
  border-radius: 50%;
  background: var(--color-button-bg-secondary);
  color: var(--accent);
  font-size: 9px;
  font-weight: 700;
}

.redbook-card__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.redbook-card__author-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redbook-card__level {
  flex: 0 0 auto;
  overflow: hidden;
  max-width: 84px;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 650;
  line-height: 1.6;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redbook-card__like,
.redbook-card__coin :deep(.coin-throw) {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 3px;
  min-height: 20px;
  padding: 0;
  color: var(--color-text-muted);
  font-size: 11px;
  line-height: 1;
}

.redbook-card__coin :deep(.coin-throw__coin) {
  width: 13px;
  height: 13px;
}

/* 自己的帖子：封面右上角一个「⋯」，点开是置顶 / 私密 / 删除 */
.redbook-card__actions {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
}

.redbook-card:hover .redbook-card__actions,
.redbook-card:focus-within .redbook-card__actions {
  opacity: 1;
}

.redbook-card--skeleton {
  display: flex;
  min-height: 280px;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 14px;
  opacity: 1;
  transform: none;
}

.redbook-skeleton {
  display: block;
  height: 10px;
  margin: 0 12px;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    var(--color-button-bg-secondary),
    var(--color-border),
    var(--color-button-bg-secondary)
  );
  background-size: 200% 100%;
  animation: redbook-shimmer 1.4s infinite linear;
}

.redbook-skeleton--cover {
  height: auto;
  aspect-ratio: 4 / 3.8;
  margin: 0;
  border-radius: 0;
}

.redbook-skeleton--short {
  width: 55%;
}

@keyframes redbook-shimmer {
  to {
    background-position: -200% 0;
  }
}

.redbook-state {
  padding: 60px 20px;
  color: var(--color-text-muted);
  font-size: 12px;
  text-align: center;
}

.redbook-load-sentinel {
  display: grid;
  min-height: 90px;
  place-items: center;
  color: var(--color-text-muted);
  font-size: 11px;
}

.redbook-load-more {
  display: block;
  margin: 26px auto 0;
  padding: 9px 22px;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: 11px;
}

@media (max-width: 680px) {
  .redbook-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 12px;
  }

  .redbook-header > div:first-child {
    display: none;
  }

  .redbook-grid,
  .redbook-column {
    gap: 9px;
  }

  .redbook-card {
    border-radius: 12px;
  }

  .redbook-card__body {
    padding: 9px;
  }

  .redbook-card__cover {
    aspect-ratio: 4 / 3.2;
  }

  .redbook-card h2 {
    font-size: 13px;
  }

  /* 触屏上卡片底部指标的可点区域加高，避免误触相邻按钮 */
  .redbook-card__like,
  .redbook-card__browse,
  .redbook-card__coin :deep(.coin-throw) {
    min-height: 40px;
  }
}

@media (max-width: 380px) {
  .redbook-card p,
  .redbook-card__browse {
    display: none;
  }

  .redbook-card__meta {
    justify-content: flex-end;
    gap: 16px;
  }
}

/* 平板竖屏（681~820px）：卡片底部指标同样保证点按面积 */
@media (max-width: 820px) {
  .redbook-card__like,
  .redbook-card__browse,
  .redbook-card__coin :deep(.coin-throw) {
    min-height: 40px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .redbook-card {
    opacity: 1;
    transform: none;
    transition: none;
  }
}

/* —— 卡片重排：封面 / 正文 / 页脚三段，页脚贴卡片底部；收藏移到页脚，不再是压在封面上的白圆 —— */
.redbook-card {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

.redbook-card__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  padding: 10px 12px 8px;
}

.redbook-card__author {
  margin-top: auto;
  margin-bottom: 6px;
}

.redbook-card__meta {
  gap: 6px;
  padding-top: 6px;
}

.redbook-card__stats {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.redbook-card__save {
  display: flex;
  flex: 0 0 auto;
}

.redbook-card__save :deep(.user-buttons__label) {
  display: none;
}

.redbook-card__save :deep(.user-buttons__btn) {
  width: 32px;
  min-width: 32px;
  min-height: 32px;
  padding: 0;
}

/* 纯文字封面：固定 4:3，短句大字居中，最多三行 */
.redbook-card__cover:has(.redbook-card__cover-text) {
  aspect-ratio: 4 / 3;
}

.redbook-card__cover-text {
  display: -webkit-box;
  max-width: 86%;
  overflow: hidden;
  gap: 0;
  font-size: clamp(18px, 2vw, 23px);
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.redbook-card__cover-text svg {
  display: none;
}

@media (max-width: 768px) {
  .redbook-card__save :deep(.user-buttons__btn) {
    width: 40px;
    min-width: 40px;
    min-height: 40px;
  }
}

/* 两列窄卡片：浏览数先让位给点赞、投币和收藏，避免页脚被挤出卡片 */
@media (max-width: 520px) {
  .redbook-card__browse {
    display: none;
  }

  .redbook-card__stats {
    gap: 8px;
  }
}
</style>
