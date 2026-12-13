<script setup lang="ts">
import type { Condition, HomeOrderBy } from '@/store/postStore'

import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import PostList from '@/components/PostList.vue'
import { usePostView } from '@/composables/usePostView'
import { useNewPostsStore } from '@/store/newPostsStore'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { getAppMainScrollContainer, getWindowScrollY, setWindowScrollY } from '@/utils/windowScroll'

defineOptions({
  name: 'HomeView',
})

type SortField = 'time' | 'like' | 'comment'

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()
const { restorePosts, storePosts, setHomeOrder, updateNum } = usePostStore()
const { posts, pinnedPosts, isLoading, hasMore, update, initialize, refreshPinned } = usePostView()
const { initNewPostsCache, newPostsNotification } = useNewPostsStore()
const scrollTop = ref(0)
const hasCache = ref(false)
const cachePosts = reactive<Post[]>([])
const cachePinnedPosts = reactive<Post[]>([])
const cacheTotalNum = ref(0)
const cacheCondition = reactive<Condition>({
  limit: 10,
  offset: 0,
  partition: '主页',
  searchsort: 'home',
  searchinfo: '',
  tag: '',
  orderBy: 'time_desc',
  timeFrom: '',
  timeTo: '',
})

// 主页列表渲染数据:置顶帖拼接在普通帖之前。
// pinnedPosts 在非主页场景下由 store 清空,所以拼接结果仍是普通帖。
const allPosts = computed<Post[]>(() => [...pinnedPosts, ...posts])

const sortField = ref<SortField>('time')
const sortDesc = ref(true)

const sortOptions: { field: SortField, label: string, icon: string }[] = [
  { field: 'time', label: '最新', icon: 'tabler:clock' },
  { field: 'like', label: '最热', icon: 'tabler:heart' },
  { field: 'comment', label: '讨论', icon: 'tabler:message' },
]

function toOrderBy(field: SortField, desc: boolean): HomeOrderBy {
  const dir = desc ? 'desc' : 'asc'
  if (field === 'time')
    return `time_${dir}` as HomeOrderBy
  if (field === 'like')
    return `like_${dir}` as HomeOrderBy
  return `comment_${dir}` as HomeOrderBy
}

function syncSortUiFromOrderBy(orderBy: string) {
  const [field, dir] = orderBy.split('_')
  if (field === 'time' || field === 'like' || field === 'comment')
    sortField.value = field
  else
    sortField.value = 'time'
  sortDesc.value = dir !== 'asc'
}

async function applySort(field: SortField) {
  if (sortField.value === field) {
    sortDesc.value = !sortDesc.value
  }
  else {
    sortField.value = field
    sortDesc.value = true
  }
  const orderBy = toOrderBy(sortField.value, sortDesc.value)
  if (!setHomeOrder(orderBy))
    return
  // 切排序后必须重新拉首页；勿在此先置 isLoading=true，
  // 否则 usePostView.update 会因 isLoading 守卫直接 return，列表被清空却不请求。
  hasMore.value = true
  await update()
  await updateNum(userInfo.phone)
}

onMounted(async () => {
  await initialize('主页')
  syncSortUiFromOrderBy('time_desc')
  await initNewPostsCache()
  hasCache.value = true
})

onActivated(async () => {
  if (!hasCache.value)
    return

  if (newPostsNotification.isVisible) {
    await initialize('主页')
    syncSortUiFromOrderBy('time_desc')
    await initNewPostsCache()
  }
  else {
    isLoading.value = true
    await restorePosts(userInfo.phone, cachePosts, cacheTotalNum.value, cacheCondition, cachePinnedPosts)
    syncSortUiFromOrderBy(cacheCondition.orderBy || 'time_desc')
    hasMore.value = cachePosts.length < cacheTotalNum.value
    isLoading.value = false
    await nextTick()
    requestAnimationFrame(() => {
      setWindowScrollY(scrollTop.value)
      requestAnimationFrame(() => setWindowScrollY(scrollTop.value))
    })
  }
})

// —— 右下角悬浮按钮：滚动回顶部 / 刷新最新内容 ——
const showBackTop = ref(false)
const refreshing = ref(false)
let homeScrollEl: HTMLElement | null = null

onMounted(bindHomeScroll)
onActivated(bindHomeScroll)
onBeforeUnmount(() => {
  homeScrollEl?.removeEventListener('scroll', onHomeScroll)
})

onBeforeRouteLeave(() => {
  scrollTop.value = getWindowScrollY()
  const data = storePosts()
  cachePosts.splice(0, cachePosts.length, ...data.cachePosts)
  cachePinnedPosts.splice(0, cachePinnedPosts.length, ...(data.cachePinnedPosts ?? []))
  cacheTotalNum.value = data.cacheTotalNum
  Object.assign(cacheCondition, data.cacheConditions)
})

function onHomeScroll() {
  showBackTop.value = getWindowScrollY() > 400
}

function scrollToTop() {
  setWindowScrollY(0)
}

/** 刷新最新内容：重新拉取主页 feed 并回到顶部 */
async function refreshFeed() {
  if (refreshing.value)
    return
  refreshing.value = true
  try {
    await initialize('主页')
    syncSortUiFromOrderBy(cacheCondition.orderBy || 'time_desc')
    await initNewPostsCache()
    setWindowScrollY(0)
  }
  finally {
    refreshing.value = false
  }
}

function bindHomeScroll() {
  homeScrollEl?.removeEventListener('scroll', onHomeScroll)
  homeScrollEl = getAppMainScrollContainer()
  homeScrollEl?.addEventListener('scroll', onHomeScroll, { passive: true })
  onHomeScroll()
}

watch(() => route.query.refresh, async (newRefresh) => {
  if (newRefresh && hasCache.value) {
    await initialize('主页')
    syncSortUiFromOrderBy('time_desc')
    await initNewPostsCache()

    const newQuery = { ...route.query }
    delete newQuery.refresh
    await router.replace({ query: newQuery })
  }
})
</script>

<template>
  <div class="home-page">
    <header class="home-page__toolbar" aria-label="主页与排序">
      <div class="home-page__sort" role="group" aria-label="帖子排序">
        <button
          v-for="opt in sortOptions"
          :key="opt.field"
          type="button"
          class="home-page__sort-btn"
          :class="{ 'home-page__sort-btn--active': sortField === opt.field }"
          @click="applySort(opt.field)"
        >
          <span>{{ opt.label }}</span>
          <Icon
            v-if="sortField === opt.field"
            :icon="sortDesc ? 'tabler:arrow-down' : 'tabler:arrow-up'"
            width="12"
            height="12"
            class="home-page__sort-dir"
            aria-hidden="true"
          />
        </button>
      </div>
    </header>

    <PostList
      :posts="allPosts"
      :is-loading="isLoading"
      :has-more="hasMore"
      :new-post-ids="newPostsNotification.newPostIds"
      @bottom="update"
      @pin-change="refreshPinned(userInfo.phone)"
    />

    <!-- 右下角悬浮按钮：刷新 / 回顶部 -->
    <div class="home-fabs">
      <button
        v-show="showBackTop"
        type="button"
        class="home-fab"
        aria-label="回到顶部"
        @click="scrollToTop"
      >
        <Icon icon="tabler:arrow-up" width="20" height="20" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="home-fab"
        :class="{ 'home-fab--spinning': refreshing }"
        aria-label="刷新最新内容"
        @click="refreshFeed"
      >
        <Icon icon="tabler:refresh" width="20" height="20" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.home-page {
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
  padding: 0;
  box-sizing: border-box;
  color: var(--color-text);
}

.home-page__toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 2px 10px;
  background: transparent;
}

/* 频道式文字 Tab：选中态浅灰胶囊 */
.home-page__sort {
  display: flex;
  align-items: center;
  gap: 6px;
}

.home-page__sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin: 0;
  padding: 6px 15px;
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  background: transparent;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active {
    color: var(--color-text);
    background: var(--color-tag-bg);
    font-weight: 700;

    &:hover {
      background: var(--color-tag-bg);
    }
  }
}

.home-page__sort-dir {
  opacity: 0.7;
}

/* 右下角悬浮按钮：刷新 / 回顶部 */
.home-fabs {
  position: fixed;
  right: 20px;
  bottom: calc(var(--music-bar-h, 0px) + 24px);
  z-index: 90;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.home-fab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-full);
  background: var(--color-card);
  border: 1px solid var(--color-border);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  color: var(--color-text-secondary);
  transition:
    transform 0.15s ease,
    color 0.15s ease,
    background 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    color: var(--accent);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }

  svg {
    width: 19px;
    height: 19px;
    flex: none;
  }
}

.home-fab--spinning svg {
  animation: home-fab-spin 0.8s linear infinite;
}

@keyframes home-fab-spin {
  to {
    transform: rotate(360deg);
  }
}

@media screen and (max-width: 768px) {
  .home-page {
    padding-top: 0;
  }

  .home-fabs {
    right: 14px;
    bottom: calc(var(--layout-bottom-nav-h, 52px) + 16px);
  }

  /* 排序行降级为次级行：上方频道 tab 已是文字式主层级，这里收紧字号与
     内边距，形成「频道（文字大）→ 排序（小胶囊）→ 内容」的清晰梯度 */
  .home-page__toolbar {
    margin-top: 0;
    padding: 0 2px 8px;
  }

  /* 排序 chips 并入全站筛选语言：默认灰底填充、激活主色 soft 底主色字
     （基准 = 发帖页选项 chip / 搜索页热词；基础规则是 PC 方言「透明底 + 灰底激活」） */
  .home-page__sort-btn {
    padding: 3px 10px;
    font-size: 13px;
    background: var(--color-tag-bg);

    &:hover {
      background: var(--color-hover);
    }

    &--active,
    &--active:hover {
      background: var(--accent-soft);
      color: var(--accent);
    }
  }

  /* 触控端不再收缩：维持 40px 视觉尺寸，透明伪元素把命中区外扩至 48px
     （触控目标不低于 44px；固定宽高带底色的按钮无法用 padding 扩热区） */
  .home-fab {
    position: relative;

    &::after {
      content: '';
      position: absolute;
      inset: -4px;
    }
  }
}
</style>
