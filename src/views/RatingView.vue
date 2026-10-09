<script setup lang="ts">
import type { RatingCategory, RatingPostItem } from '@/api/rating/types'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRatingCategories, getRatingPosts } from '@/api/rating'
import RatingCard from '@/components/rating/RatingCard.vue'
import { ratingZonePath } from '@/utils/ratingRoute'

defineOptions({ name: 'RatingView' })

const route = useRoute()
const router = useRouter()
const categories = ref<RatingCategory[]>([])
const activeCategoryID = ref(0)
const posts = ref<RatingPostItem[]>([])
const searchKeyword = ref('')
const isLoading = ref(false)
const hasMore = ref(true)
const offset = ref(0)
const limit = 20

const activeCategoryName = computed(() => {
  if (activeCategoryID.value === 0)
    return ''
  return categories.value.find(c => c.categoryID === activeCategoryID.value)?.name ?? ''
})

function parseCategoryFromRoute(): number {
  const n = Number(route.query.category)
  return Number.isFinite(n) && n > 0 ? n : 0
}

async function loadCategories() {
  categories.value = await getRatingCategories()
}

async function loadPosts(reset = false) {
  if (reset) {
    offset.value = 0
    posts.value = []
    hasMore.value = true
  }
  if (!hasMore.value && !reset)
    return
  isLoading.value = true
  const batch = await getRatingPosts({
    categoryID: activeCategoryID.value || undefined,
    searchinfo: searchKeyword.value.trim(),
    limit,
    offset: offset.value,
  })
  if (reset)
    posts.value = batch
  else
    posts.value.push(...batch)
  offset.value += batch.length
  hasMore.value = batch.length === limit
  isLoading.value = false
}

function syncRouteCategory() {
  const id = activeCategoryID.value
  const cur = parseCategoryFromRoute()
  if (cur === id)
    return
  router.replace(id > 0 ? ratingZonePath(id) : { path: '/rating' })
}

function selectCategory(id: number) {
  if (activeCategoryID.value === id)
    return
  activeCategoryID.value = id
  syncRouteCategory()
  loadPosts(true)
}

function goCreatePost() {
  const q = activeCategoryID.value > 0 ? { category: String(activeCategoryID.value) } : {}
  router.push({ path: '/rating/post', query: q })
}

function goCreateCategory() {
  router.push('/rating/category/new')
}

async function onSearch() {
  await loadPosts(true)
}

function onLikeChange(p: RatingPostItem) {
  p.isLiked = !p.isLiked
  p.like += p.isLiked ? 1 : -1
}

onMounted(async () => {
  activeCategoryID.value = parseCategoryFromRoute()
  await loadCategories()
  await loadPosts(true)
})

watch(() => route.query.category, async () => {
  const id = parseCategoryFromRoute()
  if (id !== activeCategoryID.value) {
    activeCategoryID.value = id
    await loadPosts(true)
  }
})
</script>

<template>
  <div class="rating-zone rating-page">
    <header class="rating-page__top">
      <div class="rating-page__brand">
        <Icon icon="tabler:flame" width="20" height="20" aria-hidden="true" />
        <span class="rating-page__brand-title">打分专区</span>
      </div>
      <div class="rating-page__actions">
        <button
          type="button"
          class="rating-page__btn rating-page__btn--ghost"
          aria-label="创建分区"
          @click="goCreateCategory"
        >
          <Icon icon="tabler:folder-plus" width="15" height="15" aria-hidden="true" />
          <span class="rating-page__btn-text">创建分区</span>
        </button>
        <button
          type="button"
          class="rating-page__btn rating-page__btn--primary"
          aria-label="发布评分"
          @click="goCreatePost"
        >
          <Icon icon="tabler:plus" width="15" height="15" aria-hidden="true" />
          <span class="rating-page__btn-text">发布</span>
        </button>
      </div>
    </header>

    <div class="rating-page__search">
      <Icon icon="tabler:search" width="16" height="16" class="rating-page__search-ico" aria-hidden="true" />
      <input
        v-model="searchKeyword"
        type="search"
        placeholder="搜索主题或分区名（如「其他」）"
        @keyup.enter="onSearch"
      >
      <button type="button" class="rating-page__search-go" @click="onSearch">
        搜
      </button>
    </div>

    <nav class="rating-page__cats" aria-label="分区筛选">
      <button
        type="button"
        class="rating-cat-pill"
        :class="{ 'rating-cat-pill--active': activeCategoryID === 0 }"
        @click="selectCategory(0)"
      >
        全部
      </button>
      <button
        v-for="c in categories"
        :key="c.categoryID"
        type="button"
        class="rating-cat-pill"
        :class="{ 'rating-cat-pill--active': activeCategoryID === c.categoryID }"
        @click="selectCategory(c.categoryID)"
      >
        {{ c.name }}
        <span class="rating-cat-pill__n">{{ c.postCount }}</span>
      </button>
    </nav>

    <p v-if="activeCategoryName" class="rating-page__ctx">
      当前分区：<strong>{{ activeCategoryName }}</strong>
    </p>

    <div class="rating-feed">
      <RatingCard
        v-for="p in posts"
        :key="p.ratingPostID"
        :post="p"
        @like-change="onLikeChange(p)"
      />
      <div v-if="!isLoading && posts.length === 0" class="rating-feed__empty">
        <Icon icon="tabler:star" width="36" height="36" aria-hidden="true" />
        <p>暂无内容</p>
      </div>
      <button
        v-if="hasMore && posts.length > 0"
        type="button"
        class="rating-feed__more"
        :disabled="isLoading"
        @click="loadPosts(false)"
      >
        {{ isLoading ? '…' : '加载更多' }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.rating-page {
  width: 100%;
  max-width: 720px;
  min-width: 0;
  margin: 0 auto;
  padding: 8px 10px 20px;
  box-sizing: border-box;
  overflow-x: hidden;
}

.rating-page__top {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 10px;
  min-width: 0;
}

.rating-page__brand {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--color-text);
  font-weight: 800;
  font-size: 20px;
}

.rating-page__brand-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rating-page__actions {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
}

/* 胶囊按钮：创建分区为幽灵态，发布为点缀红主按钮 */
.rating-page__btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--primary {
    background: var(--color-to-post-bg);
    color: var(--color-to-post);

    &:hover {
      background: var(--color-to-post-bg);
      color: var(--color-to-post);
      opacity: 0.9;
    }
  }
}

@media screen and (max-width: 340px) {
  .rating-page__btn-text {
    display: none;
  }

  .rating-page__btn {
    padding: 0 10px;
  }
}

/* 胶囊搜索框：标签灰底、无边框，聚焦主色描边 */
.rating-page__search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  margin-bottom: 10px;
  padding: 0 4px 0 12px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }

  input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    font-size: 14px;
    color: var(--color-text);
    padding: 7px 0;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      outline: none;
    }
  }
}

.rating-page__search-ico {
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.rating-page__search-go {
  flex-shrink: 0;
  height: 30px;
  padding: 0 14px;
  margin-right: 2px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--accent);
  color: var(--color-button, #fff);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--accent-hover);
  }
}

/* 分区 chips：单行横滑，选中态标签灰胶囊 */
.rating-page__cats {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 4px;
  margin-bottom: 6px;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;

  &::-webkit-scrollbar {
    height: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--color-border);
    border-radius: var(--radius-full);
  }
}

.rating-cat-pill {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--active,
  &--active:hover {
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-weight: 700;
  }
}

.rating-cat-pill__n {
  font-size: 11px;
  font-weight: 700;
  color: var(--color-text-muted);
}

.rating-cat-pill--active .rating-cat-pill__n {
  color: var(--color-text-secondary);
}

.rating-page__ctx {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--color-text-secondary);

  strong {
    color: var(--accent);
    font-weight: 700;
  }
}

/* 单列信息流 */
.rating-feed {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rating-feed__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  color: var(--color-text-muted);

  p {
    margin: 0;
    font-size: 14px;
  }
}

.rating-feed__more {
  align-self: center;
  min-width: 120px;
  margin-top: 4px;
  padding: 8px 20px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}
</style>
