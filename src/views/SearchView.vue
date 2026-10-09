<script setup lang="ts">
import type { Partitions } from '@/store/postStore'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import {
  computed,
  onMounted,
  ref,
  watch,
} from 'vue'

import { useRoute } from 'vue-router'
import { searchRagPosts } from '@/api/ragSearch'
import AppDatetimePicker from '@/components/AppDatetimePicker.vue'
import { showMsg } from '@/components/MessageBox'
import PostList from '@/components/PostList.vue'
import { usePostView } from '@/composables/usePostView'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'

const { search, setSearchTimeRange, refreshPosts, conditions, updateNum } = usePostStore()
const { userInfo } = useUserStore()
const route = useRoute()
const { posts, update, isLoading, hasMore, initialize } = usePostView()

const isDense = ref(false)
const keyword = ref('')
const searchInput = ref('')
const filterOpen = ref(false)
const timeFrom = ref('')
const timeTo = ref('')
const filtering = ref(false)
const isSmartMode = ref(false)
const smartLoading = ref(false)
const smartError = ref('')
const initialized = ref(false)
const _initFilterOpen = true

async function runSearch() {
  isSmartMode.value = false
  smartError.value = ''
  filtering.value = true
  hasMore.value = true
  refreshPosts()
  search(keyword.value, route.query?.partition as typeof Partitions[number] | undefined)
  setSearchTimeRange(timeFrom.value, timeTo.value)
  await update()
  await updateNum(userInfo.phone)
  filtering.value = false
}

async function runSmartSearch() {
  if (!keyword.value)
    return
  isSmartMode.value = true
  smartLoading.value = true
  smartError.value = ''
  posts.splice(0, posts.length)
  hasMore.value = false
  try {
    const response = await searchRagPosts(keyword.value, 10, 'manual')
    const ragPosts = (response.data?.results || [])
      .map(result => result.post)
      .filter((post): post is Post => !!post)
    posts.splice(0, posts.length, ...ragPosts)
  }
  catch (error) {
    smartError.value = error instanceof Error ? error.message : '智能检索失败'
  }
  finally {
    smartLoading.value = false
  }
}

const hasTimeFilter = computed(() => !!(conditions.timeFrom || conditions.timeTo))

/** 页内搜索胶囊/模式切换的统一入口：同步关键词后按模式检索。
 *  mode 缺省/误传事件对象时按当前模式处理 */
function applyInput(mode?: 'normal' | 'smart') {
  const m = mode === 'smart' || mode === 'normal' ? mode : (isSmartMode.value ? 'smart' : 'normal')
  const input = searchInput.value.trim()
  if (input)
    keyword.value = input
  if (!keyword.value)
    return
  if (m === 'smart')
    void runSmartSearch()
  else
    void runSearch()
}

function clearTimeFilter() {
  timeFrom.value = ''
  timeTo.value = ''
  void runSearch()
}

function loadMore() {
  if (isSmartMode.value)
    return
  void update()
}

async function initializeFromRoute() {
  const query = route.query
  if (!('sinfo' in query))
    return showMsg('未知的搜索')
  const sinfo = query.sinfo as string
  keyword.value = sinfo
  searchInput.value = sinfo
  isDense.value = false
  timeFrom.value = ''
  timeTo.value = ''
  smartError.value = ''
  const partition = query?.partition as typeof Partitions[number] | undefined
  if (query.timeFrom && typeof query.timeFrom === 'string')
    timeFrom.value = query.timeFrom
  if (query.timeTo && typeof query.timeTo === 'string')
    timeTo.value = query.timeTo
  if (partition === '课程专区')
    isDense.value = true
  await initialize(partition || '主页', {
    afterRefresh: () => {
      search(sinfo, partition)
      if (timeFrom.value || timeTo.value)
        setSearchTimeRange(timeFrom.value, timeTo.value)
    },
  })
  if (query.smart === '1')
    await runSmartSearch()
}

onMounted(async () => {
  await initializeFromRoute()
  initialized.value = true
})

watch(
  () => [route.query.sinfo, route.query.partition, route.query.smart, route.query.timeFrom, route.query.timeTo],
  async ([sinfo, partition, smart, timeFrom, timeTo], [previousSinfo, previousPartition, previousSmart, previousTimeFrom, previousTimeTo]) => {
    if (!initialized.value)
      return

    const queryChanged = sinfo !== previousSinfo
      || partition !== previousPartition
      || timeFrom !== previousTimeFrom
      || timeTo !== previousTimeTo

    if (queryChanged) {
      await initializeFromRoute()
      return
    }

    if (!keyword.value || smart === previousSmart)
      return
    if (smart === '1')
      await runSmartSearch()
    else
      await runSearch()
  },
)
</script>

<template>
  <div class="search-page">
    <header class="search-page__head">
      <!-- 大搜索胶囊 + 模式切换 -->
      <div class="search-page__searchrow">
        <div class="search-page__input-pill">
          <Icon icon="tabler:search" width="18" height="18" class="search-page__input-icon" aria-hidden="true" />
          <input
            v-model="searchInput"
            class="search-page__input"
            name="sinfo"
            placeholder="搜索帖子内容…"
            autocomplete="off"
            @keydown.enter="applyInput('normal')"
          >
          <button type="button" class="search-page__input-go" aria-label="搜索" @click="applyInput('normal')">
            <Icon icon="tabler:arrow-right" width="16" height="16" aria-hidden="true" />
          </button>
        </div>
        <div class="search-page__mode" role="group" aria-label="搜索模式">
          <button
            type="button"
            class="search-page__mode-btn"
            :class="{ 'search-page__mode-btn--active': !isSmartMode }"
            :aria-pressed="!isSmartMode"
            @click="applyInput('normal')"
          >
            普通
          </button>
          <button
            type="button"
            class="search-page__mode-btn"
            :class="{ 'search-page__mode-btn--active': isSmartMode }"
            :aria-pressed="isSmartMode"
            @click="applyInput('smart')"
          >
            智能
          </button>
        </div>
      </div>

      <!-- 筛选行：关键词 + 时间筛选 -->
      <div class="search-page__filterrow">
        <p v-if="keyword && !isSmartMode" class="search-page__keyword">
          关键词：<span>{{ keyword }}</span>
        </p>
        <button
          type="button"
          class="search-page__filter-chip"
          :class="{ 'search-page__filter-chip--on': hasTimeFilter }"
          :aria-expanded="filterOpen"
          @click="filterOpen = !filterOpen"
        >
          <Icon icon="tabler:filter" width="14" height="14" aria-hidden="true" />
          时间筛选
          <Icon
            icon="tabler:chevron-down"
            width="14"
            height="14"
            class="search-page__filter-chev"
            :class="{ 'search-page__filter-chev--open': filterOpen }"
            aria-hidden="true"
          />
          <span v-if="hasTimeFilter" class="search-page__filter-dot" aria-hidden="true" />
        </button>
        <button
          v-if="hasTimeFilter"
          type="button"
          class="search-page__filter-chip"
          @click="clearTimeFilter"
        >
          清除时间
        </button>
      </div>

      <div v-if="filterOpen" class="search-page__daterow">
        <AppDatetimePicker v-model="timeFrom" placeholder="开始时间" />
        <span class="search-page__sep" aria-hidden="true">—</span>
        <AppDatetimePicker v-model="timeTo" placeholder="结束时间" />
        <button
          type="button"
          class="search-page__apply"
          :disabled="filtering"
          @click="applyInput('normal')"
        >
          应用筛选
        </button>
      </div>
    </header>



    <p v-if="smartLoading" class="search-page__status">
      智能检索中...
    </p>
    <p v-if="smartError" class="search-page__error">
      {{ smartError }}
    </p>

    <PostList
      :posts="posts"
      :is-dense="isDense"
      :is-loading="isLoading || filtering || smartLoading"
      :has-more="hasMore"
      @bottom="loadMore"
    />
  </div>
</template>

<style scoped lang="scss">
.search-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 12px 1rem;
  box-sizing: border-box;
  color: var(--color-text);
}

.search-page__head {
  width: 100%;
  max-width: 720px;
  margin: 0 auto 16px;
}

/* 大搜索胶囊 + 模式切换 */
.search-page__searchrow {
  display: flex;
  align-items: center;
  gap: 10px;
}

.search-page__input-pill {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 6px 0 14px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.search-page__input-icon {
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.search-page__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: 14px;

  &::placeholder {
    color: var(--color-text-muted);
  }
}

.search-page__input-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.search-page__mode {
  display: inline-flex;
  flex-shrink: 0;
  gap: 4px;
}

.search-page__mode-btn {
  height: 44px;
  padding: 0 14px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
}

/* 筛选行：关键词 + 时间筛选 chips */
.search-page__filterrow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  max-width: 720px;
  margin: 12px auto 0;
}

.search-page__keyword {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary);

  span {
    color: var(--color-text);
    font-weight: 600;
  }
}

.search-page__filter-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    color: var(--color-text);
  }

  &--on {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.search-page__filter-chev {
  transition: transform 0.15s ease;

  &--open {
    transform: rotate(180deg);
  }
}

.search-page__filter-dot {
  position: absolute;
  top: 5px;
  right: 6px;
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--color-like);
}

/* 日期筛选行（展开态） */
.search-page__daterow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  max-width: 720px;
  margin: 10px auto 0;
  padding: 10px 12px;
  box-sizing: border-box;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);

  :deep(.search-page__sep) {
    color: var(--color-text-muted);
  }
}

.search-page__sep {
  color: var(--color-text-muted);
}

.search-page__apply {
  height: 34px;
  margin-left: auto;
  padding: 0 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--accent);
  color: var(--color-button);
  font-size: 13px;
  cursor: pointer;

  &:hover {
    background: var(--accent-hover);
  }

  &:disabled {
    opacity: 0.5;
  }
}

.search-page__status {
  margin: 0 0 12px;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
  color: var(--color-text-secondary);
  font-size: 13px;
}

.search-page__error {
  margin: 0 0 12px;
  padding: 12px 16px;
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  background: var(--color-error-soft);
  color: var(--color-error);
  font-size: 13px;
}
</style>
