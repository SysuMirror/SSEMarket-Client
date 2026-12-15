<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import NovaPostCard from '@/components/nova/NovaPostCard.vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useUserStore } from '@/store/userStore'

type FeedTab = 'latest' | 'hot' | 'featured'

const route = useRoute()
const { userInfo } = useUserStore()
const { setRecommendationFeedActive, seedHomePosts } = useNewPostsStore()
const { isBlocked } = useBlockedUsers()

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
const visiblePosts = computed(() => allPosts.value.filter(post => !isBlocked(post.UserID)))
const displayName = computed(() => (userInfo.name || '').trim() || '同学')
const xiaoqiuAvatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`
const quickLinks = [
  { label: '分区广场', icon: 'tabler:grid-dots', to: '/partitions' },
  { label: '课程评价', icon: 'tabler:school', to: '/course' },
  { label: '排行榜', icon: 'tabler:trophy', to: '/ranking' },
  { label: '小说', icon: 'tabler:book-2', to: '/novel' },
  { label: '我的收藏', icon: 'tabler:bookmark', to: '/save' },
  { label: '浏览历史', icon: 'tabler:history', to: '/history' },
]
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
  revealObserver?.disconnect()
  loadMoreObserver?.disconnect()
})
</script>

<template>
  <div class="nova-home">
    <div class="nova-home-grid">
      <section ref="feedEl" class="nova-feed" aria-label="集市帖子">
        <header class="nova-home-head">
          <div class="nova-home-head__text">
            <p class="nova-home-head__date">
              <Icon icon="tabler:calendar" width="14" height="14" />
              {{ todayText }}
            </p>
            <h1 class="nova-home-head__hello">
              {{ greeting }}，{{ displayName }}
            </h1>
            <p class="nova-home-head__sub">
              来自集市的最新讨论与热门内容
            </p>
          </div>
          <RouterLink class="nova-btn nova-btn--primary nova-home-head__ask" to="/smart-xiaoqiu">
            <Icon icon="tabler:sparkles" width="16" height="16" />
            问问小秋
          </RouterLink>
        </header>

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

      <aside class="nova-rail" aria-label="小秋与快捷入口">
        <section class="nova-panel nova-rail__xq">
          <img class="nova-rail__xq-avatar" :src="xiaoqiuAvatarUrl" alt="" width="44" height="44">
          <div class="nova-rail__xq-text">
            <h3>问问小秋</h3>
            <p>选课、实习、校园生活，随时开聊。</p>
          </div>
          <RouterLink class="nova-btn nova-btn--primary nova-rail__xq-btn" to="/smart-xiaoqiu">
            开始对话
          </RouterLink>
        </section>

        <section class="nova-panel">
          <div class="nova-panel__head">
            <h3>快捷入口</h3>
          </div>
          <div class="nova-quick-grid">
            <RouterLink
              v-for="item in quickLinks"
              :key="item.to"
              class="nova-quick"
              :to="item.to"
            >
              <span class="nova-quick__icon"><Icon :icon="item.icon" width="17" height="17" /></span>
              <b>{{ item.label }}</b>
            </RouterLink>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.nova-home-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
  padding: 20px 22px;
  border: 1px solid var(--nova-line);
  border-radius: 18px;
  background:
    linear-gradient(120deg, color-mix(in srgb, var(--nova-accent) 8%, var(--nova-surface)), var(--nova-surface) 60%),
    var(--nova-surface);
}

.nova-home-head__text {
  min-width: 0;
}

.nova-home-head__date {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--nova-muted);
  font-size: 12px;
  font-weight: 600;
}

.nova-home-head__hello {
  margin: 6px 0 4px;
  overflow: hidden;
  font-size: clamp(22px, 2.4vw, 28px);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-home-head__sub {
  color: var(--nova-ink-soft);
  font-size: 13px;
}

.nova-home-head__ask {
  flex: 0 0 auto;
}

.nova-rail__xq {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}

.nova-rail__xq-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
}

.nova-rail__xq-text h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
}

.nova-rail__xq-text p {
  margin: 3px 0 0;
  color: var(--nova-ink-soft);
  font-size: 12px;
  line-height: 1.5;
}

.nova-rail__xq-btn {
  grid-column: 1 / -1;
  width: 100%;
}

.nova-rail .nova-quick {
  min-height: 44px;
}

.nova-rail .nova-quick__icon {
  margin-left: 0;
}

.nova-rail .nova-quick b {
  margin-right: auto;
  font-size: 13px;
}

.nova-section-head {
  align-items: center;
  margin-bottom: 12px;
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

@media (max-width: 768px) {
  .nova-home {
    padding-top: 2px;
  }

  .nova-home-head {
    margin-bottom: 14px;
    padding: 14px 16px;
    border-radius: 16px;
  }

  .nova-home-head__hello {
    margin: 4px 0 0;
    font-size: 20px;
  }

  .nova-home-head__sub {
    display: none;
  }

  .nova-home-head__ask {
    min-height: 36px;
    padding: 0 12px;
  }

  .nova-section-head {
    display: block;
    margin: 0 0 10px;
  }

  .nova-section-head > div:first-child {
    display: none;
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
