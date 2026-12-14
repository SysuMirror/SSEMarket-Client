<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import NovaPostCard from '@/components/nova/NovaPostCard.vue'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useUserStore } from '@/store/userStore'

type FeedTab = 'latest' | 'hot' | 'featured'

const route = useRoute()
const { userInfo } = useUserStore()
const { setRecommendationFeedActive } = useNewPostsStore()

const PAGE_SIZE = 15
const activeTab = ref<FeedTab>('latest')
const sortOrder = ref<'time_desc' | 'like_desc' | 'comment_desc' | 'browse_desc'>('time_desc')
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
  if (!reset && loading.value)
    return
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  loadMoreError.value = ''
  const requestOffset = reset ? 0 : offset.value
  const partition = activeTab.value === 'featured' ? '精华帖' : '主页'
  const orderBy = activeTab.value === 'hot' ? 'like_desc' : sortOrder.value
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
    if (seq !== requestSeq)
      return
    feedMode.value = result.feedMode === 'recommend' ? 'recommend' : 'time'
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
    if (seq !== requestSeq)
      return
    console.error('[nova] load feed failed', cause)
    if (reset)
      error.value = '帖子加载失败，请稍后重试。'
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

function onDeleted(post: Post) {
  posts.value = posts.value.filter(item => item.PostID !== post.PostID)
  pinned.value = pinned.value.filter(item => item.PostID !== post.PostID)
  offset.value = Math.max(0, offset.value - 1)
}

function onPinChange() {
  void loadFeed(true)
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

watch(feedMode, mode => setRecommendationFeedActive(mode === 'recommend'), { immediate: true })

watch(() => route.query.refresh, (refresh) => {
  if (refresh)
    void loadFeed(true)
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
        <div class="nova-hero__heading">
          <div>
            <p class="nova-hero__greeting">
              {{ greeting }}，{{ userInfo.name || '同学' }}。
            </p>
            <h1>软件工程<em>集市</em></h1>
          </div>
          <span class="nova-eyebrow">
            <Icon icon="tabler:calendar" width="14" height="14" />
            {{ todayText }}
          </span>
        </div>
      </div>
    </section>

    <div class="nova-home-grid">
      <section ref="feedEl" class="nova-feed" aria-label="集市帖子">
        <div class="nova-section-head">
          <div>
            <h2>
              正在发生
              <span v-if="feedMode === 'recommend' && activeTab === 'latest'" class="nova-recommend-badge">
                <Icon icon="tabler:sparkles" width="12" height="12" />
                为你推荐
              </span>
            </h2>
            <p>来自集市的最新讨论与热门内容</p>
          </div>
          <div class="nova-feed-controls">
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
            <label v-if="activeTab !== 'hot'" class="nova-sort-select">
              <span>排序</span>
              <select v-model="sortOrder" aria-label="帖子排序方式" @change="loadFeed(true)">
                <option value="time_desc">时间</option>
                <option value="like_desc">点赞</option>
                <option value="comment_desc">回复</option>
                <option value="browse_desc">浏览</option>
              </select>
            </label>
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
          <NovaPostCard
            v-for="(post, index) in allPosts"
            :key="post.PostID"
            :post="post"
            :style="{ '--reveal-delay': `${Math.min(index, 6) * 45}ms` }"
            @pin-change="onPinChange"
            @deleted="onDeleted"
          />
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
.nova-hero {
  padding: 6px 0 20px;
}

.nova-hero__heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
}

.nova-hero h1 {
  margin: 0;
  font-family: inherit;
  font-size: 30px;
  font-style: normal;
  font-weight: 750;
  letter-spacing: -0.04em;
  line-height: 1.15;
  transform: none;
}

.nova-hero h1 em {
  color: var(--nova-accent);
  font-family: 'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', serif;
  font-size: 1.12em;
  font-style: italic;
  font-weight: 700;
}

.nova-hero__greeting {
  margin-bottom: 6px;
  font-size: 13px;
}

.nova-hero .nova-eyebrow {
  flex: 0 0 auto;
  padding-bottom: 3px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
}

.nova-home-grid {
  max-width: 760px;
}

.nova-section-head {
  align-items: flex-end;
  margin-bottom: 4px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--nova-line-strong);
}

.nova-section-head h2 {
  font-size: 17px;
}

.nova-feed-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.nova-sort-select {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--nova-muted);
  font-size: 11px;
}

.nova-sort-select select {
  padding: 2px 4px;
  border: 1px solid var(--nova-line);
  border-radius: 6px;
  background: var(--nova-surface);
  color: var(--nova-ink-soft);
  font: inherit;
}

.nova-recommend-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--nova-accent-tint);
  color: var(--nova-accent);
  font-size: 11px;
  font-weight: 600;
  vertical-align: middle;
}

.nova-post-card__bottom {
  flex-wrap: wrap;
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

@media (max-width: 768px) {
  .nova-home {
    padding-top: 2px;
  }

  .nova-hero {
    display: block;
    padding: 2px 0 14px;
  }

  .nova-hero__heading {
    align-items: center;
    gap: 12px;
  }

  .nova-hero h1 {
    font-size: 24px;
  }

  .nova-hero__greeting {
    margin-bottom: 3px;
    font-size: 12px;
  }

  .nova-hero .nova-eyebrow {
    font-size: 11px;
  }

  .nova-section-head {
    display: block;
    margin: 0 0 10px;
  }

  .nova-section-head h2 {
    font-size: 18px;
  }

  .nova-section-head p {
    display: none;
  }

  .nova-feed-controls {
    margin-top: 10px;
    justify-content: space-between;
    gap: 8px;
  }

  .nova-tabs {
    flex: 1;
    gap: 18px;
  }

  .nova-tab {
    min-height: 36px;
    padding: 0 2px;
  }

  .nova-sort-select {
    flex: 0 0 auto;
  }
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
}
</style>
