<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import NovaPostCard from '@/components/nova/NovaPostCard.vue'
import NovaSideDecor from '@/components/nova/NovaSideDecor.vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useUserStore } from '@/store/userStore'

type FeedTab = 'latest' | 'hot' | 'featured'
const sortOptions = [
  { value: 'time_desc', label: '时间' },
  { value: 'like_desc', label: '点赞' },
  { value: 'comment_desc', label: '回复' },
  { value: 'browse_desc', label: '浏览' },
] as const
type SortOrder = typeof sortOptions[number]['value']

const route = useRoute()
const { userInfo } = useUserStore()
const { setRecommendationFeedActive, seedHomePosts } = useNewPostsStore()
const { isBlocked } = useBlockedUsers()

const PAGE_SIZE = 15
const activeTab = ref<FeedTab>('latest')
const sortOrder = ref<SortOrder>('time_desc')
const sortOpen = ref(false)
const sortRoot = ref<HTMLElement | null>(null)
const currentSortLabel = computed(() => sortOptions.find(item => item.value === sortOrder.value)?.label || '时间')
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
    // 时间序的正常帖与新帖轮询口径一致：首屏结果直接播种轮询基线，省掉一次重复请求
    if (reset && activeTab.value === 'latest' && sortOrder.value === 'time_desc')
      seedHomePosts(result.posts.map(post => post.PostID), result.total)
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
  sortOpen.value = false
  activeTab.value = tab
  void loadFeed(true)
}

function onSortPointerDown(event: PointerEvent) {
  if (!sortRoot.value?.contains(event.target as Node))
    sortOpen.value = false
}

watch(sortOpen, (open) => {
  if (open)
    document.addEventListener('pointerdown', onSortPointerDown, true)
  else
    document.removeEventListener('pointerdown', onSortPointerDown, true)
})

function chooseSort(value: SortOrder) {
  sortOpen.value = false
  if (sortOrder.value === value)
    return
  sortOrder.value = value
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

// 只在列表本身变化（重置/追加）时重新挂观察器；不深度监听，
// 否则点赞等改动任意帖子的字段都会触发一次全列表 querySelectorAll。
watch(visiblePosts, async () => {
  await nextTick()
  setupReveal()
  setupLoadMore()
})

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
  document.removeEventListener('pointerdown', onSortPointerDown, true)
  revealObserver?.disconnect()
  loadMoreObserver?.disconnect()
})
</script>

<template>
  <div class="nova-home">
    <div class="nova-home-grid">
      <NovaSideDecor />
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
            <div v-if="activeTab !== 'hot'" ref="sortRoot" class="nova-sort-select" @keydown.esc="sortOpen = false">
              <span class="nova-sort-select__label">排序</span>
              <button
                type="button"
                class="nova-sort-btn"
                aria-haspopup="listbox"
                :aria-expanded="sortOpen"
                aria-label="帖子排序方式"
                @click="sortOpen = !sortOpen"
              >
                {{ currentSortLabel }}
                <Icon class="nova-sort-btn__chev" icon="tabler:chevron-down" width="14" height="14" aria-hidden="true" />
              </button>
              <ul v-if="sortOpen" class="nova-sort-menu" role="listbox" aria-label="帖子排序方式">
                <li v-for="option in sortOptions" :key="option.value" role="none">
                  <button
                    type="button"
                    role="option"
                    :aria-selected="sortOrder === option.value"
                    :class="{ 'is-active': sortOrder === option.value }"
                    @click="chooseSort(option.value)"
                  >
                    {{ option.label }}
                    <Icon v-if="sortOrder === option.value" icon="tabler:check" width="14" height="14" aria-hidden="true" />
                  </button>
                </li>
              </ul>
            </div>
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
        <div v-else-if="!visiblePosts.length" class="nova-empty">
          刷到的帖子都来自已屏蔽的用户。可以在设置里管理屏蔽列表。
        </div>
        <div v-else class="nova-post-list">
          <NovaPostCard
            v-for="(post, index) in visiblePosts"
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
.nova-home-grid {
  position: relative;
  max-width: 820px;
}

.nova-feed {
  position: relative;
  z-index: 1;
}

.nova-section-head {
  align-items: center;
  margin-bottom: 8px;
  padding: 0 16px;
  border: 0;
}

.nova-section-head h2 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--nova-ink);
  font-family: 'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', 'Noto Serif SC', 'Songti SC', Georgia, serif;
  font-size: 19px;
  font-style: italic;
  font-weight: 700;
  letter-spacing: 0.03em;
  line-height: 1.25;
  transform: skewX(-5deg);
  transform-origin: left center;
}

.nova-section-head h2::after {
  width: 22px;
  height: 2px;
  border-radius: 999px;
  background: var(--nova-accent);
  content: '';
  opacity: 0.75;
  transform: skewX(5deg);
}

.nova-feed-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.nova-sort-select {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--nova-muted);
  font-size: 12px;
}

.nova-sort-btn {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 4px;
  padding: 0 9px 0 10px;
  border: 1px solid var(--nova-line);
  border-radius: 8px;
  background: transparent;
  color: var(--nova-ink-soft);
  cursor: pointer;
  font: inherit;
  font-weight: 600;
  transition:
    border-color 150ms ease,
    background 150ms ease,
    color 150ms ease;
}

.nova-sort-btn:hover,
.nova-sort-btn[aria-expanded='true'] {
  border-color: var(--nova-line-strong);
  background: color-mix(in srgb, var(--nova-surface) 65%, transparent);
  color: var(--nova-ink);
}

.nova-sort-btn:focus-visible {
  border-color: var(--nova-accent);
  outline: none;
  box-shadow: 0 0 0 3px var(--nova-accent-tint);
}

.nova-sort-btn__chev {
  transition: transform 150ms ease;
}

.nova-sort-btn[aria-expanded='true'] .nova-sort-btn__chev {
  transform: rotate(180deg);
}

.nova-sort-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: flex;
  min-width: 112px;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 4px;
  border: 1px solid var(--nova-line);
  border-radius: 10px;
  background: var(--nova-surface);
  box-shadow: 0 10px 28px rgba(20, 30, 45, 0.14);
  list-style: none;
}

.nova-sort-menu button {
  display: flex;
  width: 100%;
  min-height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--nova-ink-soft);
  cursor: pointer;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
}

.nova-sort-menu button:hover,
.nova-sort-menu button:focus-visible {
  background: var(--nova-surface-2);
  color: var(--nova-ink);
  outline: none;
}

.nova-sort-menu button.is-active {
  color: var(--nova-accent);
  font-weight: 700;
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
  font-size: 12px;
}

@media (max-width: 768px) {
  .nova-home {
    padding-top: 0;
  }

  .nova-section-head {
    display: flex;
    margin: 0 0 2px;
    padding: 0 2px;
  }

  .nova-section-head > div:first-child {
    display: none;
  }

  .nova-feed-controls {
    width: 100%;
    justify-content: space-between;
    gap: 8px;
  }

  .nova-tabs {
    flex: 1;
    gap: 18px;
  }

  .nova-tab {
    min-height: 40px;
    padding: 0 2px;
  }

  .nova-sort-select {
    flex: 0 0 auto;
  }

  .nova-sort-btn {
    min-height: 40px;
  }

  .nova-sort-menu button {
    min-height: 42px;
    font-size: 13px;
  }
}

@media (max-width: 680px) {
  .nova-post-card__bottom {
    gap: 10px;
  }
}
</style>
