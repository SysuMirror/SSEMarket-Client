<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import PostAudioButton from '@/components/PostAudioButton.vue'
import PostImageStrip from '@/components/PostImageStrip.vue'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { stripPostImageMarkup } from '@/utils/postImages'

type FeedTab = 'latest' | 'hot' | 'featured'

const router = useRouter()
const { userInfo } = useUserStore()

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

const allPosts = computed(() => [...pinned.value, ...posts.value])
const todayText = computed(() => new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
}).format(new Date()))
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6)
    return '夜深了'
  if (hour < 11)
    return '早上好'
  if (hour < 14)
    return '中午好'
  if (hour < 18)
    return '下午好'
  return '晚上好'
})

const tabs: { key: FeedTab, label: string }[] = [
  { key: 'latest', label: '最新' },
  { key: 'hot', label: '热门' },
  { key: 'featured', label: '精华' },
]

async function loadFeed(reset = true) {
  if (loading.value)
    return
  loading.value = true
  error.value = ''
  loadMoreError.value = ''
  const requestOffset = reset ? 0 : offset.value
  const partition = activeTab.value === 'featured' ? '精华帖' : '主页'
  const orderBy = activeTab.value === 'hot' ? 'like_desc' : 'time_desc'
  try {
    const result = await getPosts({
      limit: PAGE_SIZE,
      offset: requestOffset,
      partition,
      searchsort: 'home',
      searchinfo: '',
      userTelephone: userInfo.phone,
      tag: '',
      orderBy,
    })
    if (reset) {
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
  }
  catch (cause) {
    console.error('[nova] load feed failed', cause)
    if (reset)
      error.value = '帖子加载失败，请稍后重试。'
    else
      loadMoreError.value = '加载失败，点击重试'
  }
  finally {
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

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
    return ''
  const diff = Date.now() - date.getTime()
  if (diff < 60_000)
    return '刚刚'
  if (diff < 3_600_000)
    return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000)
    return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 604_800_000)
    return `${Math.floor(diff / 86_400_000)} 天前`
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(date)
}

function avatarFor(post: Post) {
  return post.UserAvatar || defaultAvatarFor(post.UserID || 0)
}

function excerpt(post: Post) {
  return stripPostImageMarkup(post.Content || '')
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]\([^)]*$/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function compactNumber(value: number) {
  if (value >= 10_000)
    return `${(value / 10_000).toFixed(1)}w`
  if (value >= 1_000)
    return `${(value / 1_000).toFixed(1)}k`
  return String(value || 0)
}

function openPost(post: Post) {
  router.push(`/postdetail/${post.PostID}`)
}

const feedEl = ref<HTMLElement | null>(null)
const loadMoreEl = ref<HTMLElement | null>(null)
let revealObserver: IntersectionObserver | null = null
let loadMoreObserver: IntersectionObserver | null = null

function setupReveal() {
  if (!feedEl.value)
    return
  const cards = Array.from(feedEl.value.querySelectorAll<HTMLElement>('.nova-post-card:not(.is-visible)'))
  if (!cards.length)
    return
  if (typeof IntersectionObserver === 'undefined') {
    cards.forEach(card => card.classList.add('is-visible'))
    return
  }
  revealObserver ??= new IntersectionObserver((entries) => {
    for (const entry of entries)
      entry.target.classList.toggle('is-visible', entry.isIntersecting)
  }, { threshold: 0.08, rootMargin: '0px 0px -36px' })
  cards.forEach(card => revealObserver!.observe(card))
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

watch(allPosts, async () => {
  await nextTick()
  setupReveal()
  setupLoadMore()
}, { deep: true })

onMounted(async () => {
  await loadFeed(true)
  setupReveal()
  setupLoadMore()
})

onBeforeUnmount(() => {
  revealObserver?.disconnect()
  loadMoreObserver?.disconnect()
})
</script>

<template>
  <div class="nova-home">
    <section class="nova-hero">
      <div class="nova-hero__content">
        <span class="nova-eyebrow">
          <Icon icon="tabler:sparkles" width="14" height="14" />
          {{ todayText }}
        </span>
        <p class="nova-hero__greeting">
          {{ greeting }}，{{ userInfo.name || '同学' }}。
        </p>
        <h1>今天，<em>集市</em>里发生了什么？</h1>
        <p class="nova-hero__desc">
          课程经验、校园信息、技术分享与生活碎片，都在这里。新版保留了全部旧版能力，只把信息整理得更清楚一点。
        </p>
      </div>
    </section>

    <div class="nova-home-grid">
      <section ref="feedEl" class="nova-feed" aria-label="集市帖子">
        <div class="nova-section-head">
          <div>
            <h2>正在发生</h2>
            <p>来自集市的最新讨论与热门内容</p>
          </div>
          <div class="nova-tabs" role="tablist" aria-label="帖子排序">
            <button
              v-for="tab in tabs"
              :key="tab.key"
              type="button"
              class="nova-tab"
              :class="{ 'nova-tab--active': activeTab === tab.key }"
              role="tab"
              :aria-selected="activeTab === tab.key"
              @click="selectTab(tab.key)"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <div v-if="error" class="nova-empty">
          {{ error }}
          <button class="nova-btn nova-load-more" type="button" @click="loadFeed(true)">
            重新加载
          </button>
        </div>
        <div v-else-if="!loaded && !error" class="nova-post-list">
          <div v-for="n in 4" :key="n" class="nova-skeleton-card">
            <span class="nova-skeleton-line" />
            <span class="nova-skeleton-line" />
            <span class="nova-skeleton-line" />
            <span class="nova-skeleton-line" />
          </div>
        </div>
        <div v-else-if="!allPosts.length" class="nova-empty">
          这里还没有帖子，来发布第一条讨论吧。
        </div>
        <div v-else class="nova-post-list">
          <article
            v-for="(post, index) in allPosts"
            :key="post.PostID"
            class="nova-post-card"
            :class="{ 'nova-post-card--pinned': post.IsPinned }"
            :style="{ '--reveal-delay': `${Math.min(index, 6) * 45}ms` }"
            @click="openPost(post)"
          >
            <div class="nova-post-card__top">
              <span class="nova-avatar">
                <img :src="avatarFor(post)" :alt="post.UserName">
              </span>
              <span class="nova-post-card__author">{{ post.IsAnonymous ? '匿名同学' : post.UserName }}</span>
              <span class="nova-post-card__dot">·</span>
              <span class="nova-post-card__time">{{ formatTime(post.PostTime) }}</span>
              <span v-if="post.IsPinned" class="nova-pin">
                <Icon icon="tabler:pin-filled" width="12" height="12" />
                置顶
              </span>
            </div>
            <h3>{{ post.Title }}</h3>
            <p class="nova-post-card__excerpt">
              {{ excerpt(post) || '点击查看这条讨论。' }}
            </p>
            <PostImageStrip :post="post" />
            <div v-if="post.HotComment" class="nova-post-card__comment">
              <span class="nova-post-card__comment-name">{{ post.HotComment.userName }}</span>
              <span class="nova-post-card__comment-text">{{ post.HotComment.content }}</span>
              <span class="nova-post-card__comment-like"><Icon icon="tabler:heart" width="12" height="12" />{{ post.HotComment.likeNum }}</span>
            </div>
            <div class="nova-post-card__bottom">
              <span v-if="post.Tag" class="nova-tag">
                <Icon icon="tabler:tag" width="11" height="11" />
                {{ post.Tag.split(/[,，]/)[0] }}
              </span>
              <span class="nova-metric">
                <Icon icon="tabler:message-circle" width="13" height="13" />
                {{ compactNumber(post.Comment) }}
              </span>
              <span class="nova-metric">
                <Icon icon="tabler:heart" width="13" height="13" />
                {{ compactNumber(post.Like) }}
              </span>
              <span class="nova-metric">
                <Icon icon="tabler:eye" width="13" height="13" />
                {{ compactNumber(post.Browse) }}
              </span>
              <span class="nova-metric nova-metric--heat">
                <Icon icon="tabler:flame" width="13" height="13" />
                {{ compactNumber(post.Heat) }}
              </span>
              <span class="nova-post-card__audio" @click.stop>
                <PostAudioButton :post-id="post.PostID" compact />
              </span>
            </div>
          </article>
        </div>

        <div ref="loadMoreEl" class="nova-load-sentinel">
          <button
            v-if="loadMoreError"
            class="nova-btn nova-load-more"
            type="button"
            @click="retryLoadMore"
          >
            加载失败，点击重试
          </button>
          <button
            v-else-if="hasMore"
            class="nova-btn nova-load-more"
            type="button"
            :disabled="loading"
            @click="loadFeed(false)"
          >
            {{ loading ? '加载中…' : '加载更多讨论' }}
          </button>
          <span v-else-if="loaded && posts.length">已经到底了</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.nova-post-card__bottom {
  flex-wrap: wrap;
}

.nova-post-card__audio {
  display: inline-flex;
  margin-left: auto;
}

.nova-load-sentinel {
  display: grid;
  min-height: 84px;
  place-items: center;
  color: var(--nova-muted);
  font-size: 11px;
}

.nova-post-card__comment {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
  padding: 9px 11px;
  border-left: 2px solid var(--nova-line-strong);
  background: var(--nova-surface-2);
  color: var(--nova-ink-soft);
  font-size: 11px;
  line-height: 1.6;
}

.nova-post-card__comment-name {
  flex: 0 0 auto;
  color: var(--nova-muted);
  font-weight: 700;
}

.nova-post-card__comment-text {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-post-card__comment-like {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 3px;
  color: var(--nova-muted);
}

@media (max-width: 680px) {
  .nova-post-card__bottom {
    gap: 10px;
  }

  .nova-post-card__audio {
    margin-left: 0;
  }
}
</style>
