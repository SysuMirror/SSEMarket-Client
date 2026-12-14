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

import { useRoute, useRouter } from 'vue-router'
import { searchRagPosts } from '@/api/ragSearch'
import AppDatetimePicker from '@/components/AppDatetimePicker.vue'
import { showMsg } from '@/components/MessageBox'
import PostList from '@/components/PostList.vue'
import SearchSuggestPanel from '@/components/search/SearchSuggestPanel.vue'
import { usePostView } from '@/composables/usePostView'
import { useSearchHistory } from '@/composables/useSearchHistory'
import { fetchHotQueries, type HotQuery } from '@/api/ragSearch'
import { usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'

const { search, setSearchTimeRange, refreshPosts, conditions, updateNum } = usePostStore()
const { userInfo } = useUserStore()
const route = useRoute()
const router = useRouter()
const { posts, update, isLoading, hasMore, initialize } = usePostView()

/** 沉浸头部返回钮：有上级历史则返回，直链/外跳进入则回首页 */
function backFromSearch() {
  const state = window.history.state as { back?: string } | null
  if (state?.back)
    router.back()
  else
    router.replace({ path: '/' })
}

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

/** 搜索胶囊聚焦时的联想下拉（历史 + 热词直达） */
const suggestOpen = ref(false)

// —— 搜索历史 / 大家都在搜（未搜索时的空态内容） ——
const { items: historyItems, addSearchHistory, removeSearchHistory, clearSearchHistory } = useSearchHistory()
const hotQueries = ref<HotQuery[]>([])

function searchWord(word: string) {
  const w = word.trim()
  if (!w)
    return
  searchInput.value = w
  keyword.value = w
  if (isSmartMode.value)
    void runSmartSearch()
  else
    void runSearch()
}

async function runSearch() {
  isSmartMode.value = false
  smartError.value = ''
  filtering.value = true
  hasMore.value = true
  refreshPosts()
  addSearchHistory(keyword.value)
  search(keyword.value, route.query?.partition as typeof Partitions[number] | undefined)
  setSearchTimeRange(timeFrom.value, timeTo.value)
  await update()
  await updateNum(userInfo.phone)
  filtering.value = false
}

async function runSmartSearch() {
  if (!keyword.value)
    return
  addSearchHistory(keyword.value)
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
  // 关键词参数兼容 sinfo / keyword（站内跳转用 sinfo，外链与手输常用 keyword）
  const sinfo = (query.sinfo ?? query.keyword) as string | undefined
  // 无关键词直进：静默初始化主页内容流作为默认浏览内容（探索态），由「搜索历史 / 大家都在搜」空态块接手提示
  if (!sinfo) {
    await initialize('主页')
    return
  }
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
  // 详情弹窗的背景衬底会在「路由已切走」的状态下挂载本组件：
  // 此时不做任何初始化（画面被舞台裁剪不可见），保持空壳即可
  if (route.name !== 'Search')
    return
  await initializeFromRoute()
  initialized.value = true
  fetchHotQueries(8)
    .then(list => hotQueries.value = list.slice(0, 8))
    .catch(() => {})
})

watch(
  () => [route.query.sinfo ?? route.query.keyword, route.query.partition, route.query.smart, route.query.timeFrom, route.query.timeTo],
  async ([sinfo, partition, smart, timeFrom, timeTo], [previousSinfo, previousPartition, previousSmart, previousTimeFrom, previousTimeTo]) => {
    if (!initialized.value)
      return
    // 详情弹窗期间本组件作为背景衬底挂载，全局路由已切走（query 全变）：
    // 此时必须保持「离开时」的画面，不得响应路由重置成探索态
    if (route.name !== 'Search')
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
      <!-- 搜索胶囊：移动端沉浸头部带返回钮（全局顶栏已隐藏），PC 常规搜索头 -->
      <div class="search-page__searchrow">
        <button type="button" class="search-page__back" aria-label="返回" @click="backFromSearch">
          <Icon icon="tabler:chevron-left" width="24" height="24" aria-hidden="true" />
        </button>
        <div class="search-page__input-pill">
          <Icon icon="tabler:search" width="18" height="18" class="search-page__input-icon" aria-hidden="true" />
          <input
            v-model="searchInput"
            class="search-page__input"
            name="sinfo"
            placeholder="搜索帖子内容…"
            autocomplete="off"
            @focus="suggestOpen = true"
            @blur="suggestOpen = false"
            @keydown.esc="suggestOpen = false"
            @keydown.enter="applyInput('normal')"
          >
          <button type="button" class="search-page__input-go" aria-label="搜索" @click="applyInput(isSmartMode ? 'smart' : 'normal')">
            <Icon icon="tabler:search" width="16" height="16" aria-hidden="true" />
          </button>

          <SearchSuggestPanel
            v-if="suggestOpen && (historyItems.length || hotQueries.length)"
            class="search-page__suggest"
            :history="historyItems"
            :hot="hotQueries"
            @pick="(w) => { suggestOpen = false; searchWord(w) }"
            @remove="removeSearchHistory"
            @clear-history="clearSearchHistory"
          />
        </div>
      </div>

      <!-- Tab 行：搜索模式（普通/智能）+ 右侧时间筛选入口（未搜索时隐藏） -->
      <div v-show="keyword" class="search-page__tabs">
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
        <div class="search-page__filters">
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

    <!-- 未搜索：探索态（搜索历史 + 大家都在搜 + 最新内容流）；有关键词：结果流 -->
    <template v-if="!keyword">
      <div v-if="historyItems.length" class="search-page__block">
        <div class="search-page__block-head">
          <span class="search-page__block-title">搜索历史</span>
          <button type="button" class="search-page__block-clear" @click="clearSearchHistory">
            <Icon icon="tabler:trash" width="14" height="14" aria-hidden="true" />
            清空
          </button>
        </div>
        <div class="search-page__chips">
          <button
            v-for="word in historyItems"
            :key="word"
            type="button"
            class="search-page__word-chip"
            @click="searchWord(word)"
          >
            <Icon icon="tabler:history" width="14" height="14" aria-hidden="true" />
            {{ word }}
            <span
              class="search-page__word-remove"
              role="button"
              aria-label="删除该条历史"
              @click.stop="removeSearchHistory(word)"
            >
              <Icon icon="tabler:x" width="12" height="12" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>

      <div v-if="hotQueries.length" class="search-page__block">
        <div class="search-page__block-head">
          <span class="search-page__block-title">大家都在搜</span>
        </div>
        <div class="search-page__chips">
          <button
            v-for="(hot, i) in hotQueries"
            :key="hot.query"
            type="button"
            class="search-page__word-chip"
            @click="searchWord(hot.query)"
          >
            <span class="search-page__word-rank" :class="{ 'search-page__word-rank--hot': i < 3 }">{{ i + 1 }}</span>
            {{ hot.query }}
          </button>
        </div>
      </div>

      <div class="search-page__block">
        <div class="search-page__block-head">
          <span class="search-page__block-title">最新内容</span>
        </div>
      </div>
    </template>

    <div v-else class="search-page__resultmeta">
      共 <b>{{ posts.length }}</b> 条与「{{ keyword }}」相关的结果
    </div>

    <!-- 结果流顶部：大家都在搜（横滑热词，快速换词） -->
    <div v-if="keyword && hotQueries.length" class="search-page__also">
      <span class="search-page__also-label">
        <Icon icon="tabler:flame" width="14" height="14" aria-hidden="true" />
        大家都在搜
      </span>
      <div v-scroll-fade class="search-page__also-row" style="--xfade-bg: var(--color-bg)">
        <button
          v-for="hot in hotQueries"
          :key="hot.query"
          type="button"
          class="search-page__also-chip"
          @click="searchWord(hot.query)"
        >
          {{ hot.query }}
        </button>
      </div>
    </div>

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
  position: sticky;
  top: 0;
  z-index: 20;
  width: 100%;
  max-width: 720px;
  margin: 0 auto 16px;
  padding: 12px 0 10px;
  /* 与页面同底色，消除头部白块与页面的割裂；sticky 仍遮挡滚动内容 */
  background: var(--color-bg);
}

/* 大搜索胶囊 + 模式切换 */
.search-page__searchrow {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 返回钮：仅移动端沉浸头部显示（PC 有全局顶栏，无需返回） */
.search-page__back {
  display: none;
}

.search-page__input-pill {
  flex: 1 1 auto;
  min-width: 0;
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 6px 0 14px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  background: var(--color-card);
  transition: box-shadow 0.15s ease, border-color 0.15s ease;

  &:focus-within {
    border-color: transparent;
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

/* 联想下拉：贴胶囊左缘，宽度与胶囊一致 */
.search-page__suggest {
  left: 0;
  right: 0;
}

/* 结果流顶部热词行 */
.search-page__also {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 12px;
}

.search-page__also-label {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-secondary);
  font-size: 12.5px;
}

.search-page__also-row {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;

  &::-webkit-scrollbar {
    display: none;
  }
}

.search-page__also-chip {
  flex-shrink: 0;
  padding: 5px 12px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 12.5px;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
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

/* 移动端沉浸头部覆写（须置于上述基础规则之后，媒体查询不提升特异性）：
   全局顶栏已隐藏，本头接管顶部（含安全区）并补返回钮 */
@media (max-width: 768px) {
  .search-page__head {
    padding-top: calc(8px + env(safe-area-inset-top, 0px));
  }

  .search-page__back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    cursor: pointer;

    &:active {
      background: var(--color-hover);
    }
  }

  /* 胶囊内不放左侧搜索 icon：右侧主色圆钮就是搜索动作，双放大镜冗余 */
  .search-page__input-icon {
    display: none;
  }

  /* 胶囊改浅灰填充：描边在浅底上对比度不足，填充胶囊也与站内其他 pill 同语言 */
  .search-page__input-pill {
    border: none;
    background: var(--color-tag-bg);
    padding-right: 8px;
  }

  /* 结果页热词 chip 补到 32px 档，与搜索历史词 chip 同高 */
  .search-page__also-chip {
    padding: 6px 12px;
  }
}

/* 移动端输入字号 ≥16px：iOS 聚焦小于 16px 的输入框会强制放大整页 */
@media (max-width: 768px) {
  .search-page__input {
    font-size: 16px;
  }
}

.search-page__input-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button);
  cursor: pointer;
  transition: background 0.15s ease;

  /* svg 是 flex item，需固定尺寸防 flex 压缩（否则图标被压成细条） */
  svg {
    width: 18px;
    height: 18px;
    flex: none;
  }

  &:hover {
    background: var(--accent-hover);
  }
}

/* 搜索模式 tab：下划线激活（对齐主流社区搜索头类型 tab） */
.search-page__mode {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}

.search-page__mode-btn {
  position: relative;
  padding: 6px 2px 10px;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;

  &::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 4px;
    width: 0;
    height: 3px;
    border-radius: 2px;
    background: var(--color-primary);
    transform: translateX(-50%);
    transition: width 0.18s ease;
  }

  &:hover {
    color: var(--color-text);
  }

  &--active {
    color: var(--color-text);
    font-weight: 700;

    &::after {
      width: 22px;
    }
  }
}

/* Tab 行：模式在左、时间筛选在右 */
.search-page__tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  max-width: 720px;
  margin: 2px auto 0;
  border-bottom: 1px solid var(--color-border);
}

.search-page__filters {
  display: inline-flex;
  align-items: center;
  gap: 8px;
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
  background: var(--color-primary);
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

/* 未搜索空态：搜索历史 + 大家都在搜 */
.search-page__explore {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
}

.search-page__block {
  margin-bottom: 22px;
}

.search-page__block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.search-page__block-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text);
}

.search-page__block-clear {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: none;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
  cursor: pointer;

  &:hover {
    color: var(--color-text);
  }
}

.search-page__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.search-page__word-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.search-page__word-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-right: -4px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);

  &:hover {
    background: var(--color-hover);
    color: var(--color-error);
  }
}

.search-page__word-rank {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-muted);

  &--hot {
    color: var(--color-like);
  }
}

.search-page__explore-empty {
  padding: 48px 0;
  text-align: center;
  font-size: 14px;
  color: var(--color-text-muted);
}

/* 结果计数行 */
.search-page__resultmeta {
  margin: 4px 0 12px;
  font-size: 13px;
  color: var(--color-text-secondary);

  b {
    color: var(--color-text);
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

/* 移动端：时间筛选 chip 升到 32px 档，与全站筛选胶囊同高（基础规则 30px 为 PC 值；
   媒体查询置于基础规则之后，媒体查询不提升特异性） */
@media (max-width: 768px) {
  .search-page__filter-chip {
    height: 32px;
  }
}
</style>
