<script setup lang="ts">
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getPosts } from '@/api/browse/getPost'
import PostAudioButton from '@/components/PostAudioButton.vue'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'

type FeedTab = 'latest' | 'hot' | 'featured'

const router = useRouter()
const { userInfo } = useUserStore()
const features = useFeatureFlagStore()

const activeTab = ref<FeedTab>('latest')
const posts = ref<Post[]>([])
const pinned = ref<Post[]>([])
const total = ref(0)
const loading = ref(false)
const loaded = ref(false)
const error = ref('')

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

const pageStats = computed(() => {
  const source = allPosts.value
  return {
    posts: total.value || source.length,
    comments: source.reduce((sum, item) => sum + (item.Comment || 0), 0),
    likes: source.reduce((sum, item) => sum + (item.Like || 0), 0),
  }
})

const topics = computed<Array<[string, number]>>(() => {
  const counts = new Map<string, number>()
  for (const post of allPosts.value) {
    for (const raw of (post.Tag || '').split(/[,，]/)) {
      const tag = raw.trim()
      if (tag)
        counts.set(tag, (counts.get(tag) || 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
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
  const offset = reset ? 0 : posts.value.length
  const partition = activeTab.value === 'featured' ? '精华帖' : '主页'
  const orderBy = activeTab.value === 'hot' ? 'like_desc' : 'time_desc'
  try {
    const result = await getPosts({
      limit: 10,
      offset,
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
    }
    else {
      posts.value.push(...result.posts)
    }
    total.value = result.total
    loaded.value = true
  }
  catch {
    error.value = '帖子加载失败，请稍后重试。'
  }
  finally {
    loading.value = false
  }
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

function excerpt(post: Post) {
  return (post.Content || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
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

function openTag(tag: string) {
  router.push({ path: '/search', query: { sinfo: tag } })
}

onMounted(() => loadFeed(true))
</script>

<template>
  <div class="nova-home">
    <section class="nova-hero">
      <div class="nova-hero__content">
        <span class="nova-eyebrow">
          <Icon icon="tabler:sparkles" width="14" height="14" />
          {{ todayText }} · Nova
        </span>
        <h1>{{ greeting }}，{{ userInfo.name || '同学' }}。<br>今天，<em>集市</em>里发生了什么？</h1>
        <p>课程经验、校园信息、技术分享与生活碎片，都在这里。新版保留了全部旧版能力，只把信息整理得更清楚一点。</p>
        <div class="nova-hero__actions">
          <RouterLink class="nova-btn nova-btn--primary" to="/post">
            <Icon icon="tabler:edit" width="16" height="16" />
            分享点什么
          </RouterLink>
          <RouterLink class="nova-btn" to="/partitions">
            <Icon icon="tabler:layout-grid" width="16" height="16" />
            浏览分区
          </RouterLink>
          <RouterLink
            v-if="features.isEnabled('xiaoqiu.enabled')"
            class="nova-btn nova-btn--ghost"
            to="/smart-xiaoqiu"
          >
            <Icon icon="tabler:robot" width="16" height="16" />
            问问小秋
          </RouterLink>
        </div>
      </div>
      <div class="nova-hero__panel">
        <span class="nova-hero__panel-label">集市动态</span>
        <strong class="nova-hero__panel-value">{{ compactNumber(pageStats.posts) }}</strong>
        <span class="nova-hero__panel-hint">条讨论正在发生</span>
        <div class="nova-mini-stats">
          <div class="nova-mini-stat">
            <b>{{ compactNumber(pageStats.comments) }}</b>
            <span>本页回复</span>
          </div>
          <div class="nova-mini-stat">
            <b>{{ compactNumber(pageStats.likes) }}</b>
            <span>本页点赞</span>
          </div>
          <div class="nova-mini-stat">
            <b>{{ allPosts.length }}</b>
            <span>已加载</span>
          </div>
        </div>
      </div>
    </section>

    <div class="nova-home-grid">
      <section class="nova-feed" aria-label="集市帖子">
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
        <div v-else-if="loading && !loaded" class="nova-post-list">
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
            v-for="post in allPosts"
            :key="post.PostID"
            class="nova-post-card"
            :class="{ 'nova-post-card--pinned': post.IsPinned }"
            @click="openPost(post)"
          >
            <div class="nova-post-card__top">
              <span class="nova-avatar">
                <img v-if="post.UserAvatar" :src="post.UserAvatar" alt="">
                <span v-else>{{ post.UserName?.slice(0, 1) || '同' }}</span>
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

        <button
          v-if="loaded && posts.length < total"
          class="nova-btn nova-load-more"
          type="button"
          :disabled="loading"
          @click="loadFeed(false)"
        >
          {{ loading ? '加载中…' : '加载更多讨论' }}
        </button>
      </section>

      <aside class="nova-rail" aria-label="快捷入口与话题">
        <section class="nova-panel">
          <div class="nova-panel__head">
            <h3>快捷入口</h3>
            <Icon icon="tabler:arrow-up-right" width="15" height="15" />
          </div>
          <div class="nova-quick-grid">
            <RouterLink
              v-if="features.isEnabled('xiaoqiu.enabled')"
              class="nova-quick"
              to="/smart-xiaoqiu"
            >
              <span class="nova-quick__icon"><Icon icon="tabler:robot" width="17" height="17" /></span>
              <b>小秋</b>
              <span>AI 对话与帮助</span>
            </RouterLink>
            <RouterLink
              v-if="features.isEnabled('music.enabled')"
              class="nova-quick"
              to="/music"
            >
              <span class="nova-quick__icon"><Icon icon="tabler:music" width="17" height="17" /></span>
              <b>音乐</b>
              <span>听见集市</span>
            </RouterLink>
            <RouterLink
              v-if="features.isEnabled('shop.enabled')"
              class="nova-quick"
              to="/shop"
            >
              <span class="nova-quick__icon"><Icon icon="tabler:shopping-bag" width="17" height="17" /></span>
              <b>商城</b>
              <span>好物与闲置</span>
            </RouterLink>
            <RouterLink class="nova-quick" to="/resume">
              <span class="nova-quick__icon"><Icon icon="tabler:file-text" width="17" height="17" /></span>
              <b>简历</b>
              <span>看见彼此</span>
            </RouterLink>
          </div>
        </section>

        <section class="nova-panel">
          <div class="nova-panel__head">
            <h3>热门话题</h3>
            <span>本页</span>
          </div>
          <div v-if="!topics.length" class="nova-topic-list">
            <span class="nova-metric">暂无话题</span>
          </div>
          <div v-else class="nova-topic-list">
            <button
              v-for="(topic, index) in topics"
              :key="topic[0]"
              type="button"
              class="nova-topic"
              style="border:0;background:transparent;cursor:pointer;text-align:left"
              @click="openTag(topic[0])"
            >
              <span class="nova-topic__index">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="nova-topic__name"># {{ topic[0] }}</span>
              <span class="nova-topic__count">{{ topic[1] }} 帖</span>
            </button>
          </div>
        </section>

        <section class="nova-panel">
          <div class="nova-panel__head">
            <h3>集市提示</h3>
            <Icon icon="tabler:info-circle" width="15" height="15" />
          </div>
          <div class="nova-notice-list">
            <div class="nova-notice">
              <b>友善讨论，保留真实</b>
              <p>匿名不是伤害他人的理由。发布前多想一秒，也让信息更有价值。</p>
            </div>
            <div class="nova-notice">
              <b>新版仍在成长</b>
              <p>你正在体验 Nova 前端，旧版入口始终保留，可以随时返回。</p>
            </div>
          </div>
        </section>
      </aside>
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

@media (max-width: 680px) {
  .nova-post-card__bottom {
    gap: 10px;
  }

  .nova-post-card__audio {
    margin-left: 0;
  }
}
</style>
