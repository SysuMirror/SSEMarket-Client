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
  <!-- 根元素双写 rating-page 类：布局层 .content:not(.content--layout-fill) > *
       会把子页压回 max-width:100%，配合样式里 div.rating-page.rating-page 的更高特异性压回 720px -->
  <div class="rating-zone rating-page rating-page">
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

    <!-- 通栏搜索胶囊：标签灰底、聚焦主色描边环；搜索图标并入右端作提交钮（对齐顶栏搜索写法） -->
    <div class="rating-page__search">
      <input
        v-model="searchKeyword"
        type="search"
        placeholder="搜索主题或分区名（如「其他」）"
        @keyup.enter="onSearch"
      >
      <button type="button" class="rating-page__search-go" aria-label="搜索" @click="onSearch">
        <Icon icon="tabler:search" width="18" height="18" aria-hidden="true" />
      </button>
    </div>

    <nav v-scroll-fade class="rating-page__cats" style="--xfade-bg: var(--color-bg)" aria-label="分区筛选">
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
/* 双写类名 + 元素前缀提高特异性（编译后 0,3,1）：布局层 .content:not(.content--layout-fill) > *
   为 (0,3,0)，且布局与视图的样式注入顺序随异步 chunk 加载快慢波动，
   同特异性按顺序决胜不可靠，这里必须严格更高才能确保 720px 列宽生效 */
div.rating-page.rating-page {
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
  transition:
    background 0.15s ease,
    color 0.15s ease;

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

/* 胶囊搜索框：通栏标签灰底、无边框，聚焦主色描边环（对齐顶栏搜索） */
.rating-page__search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  margin-bottom: 10px;
  padding: 0 4px 0 14px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition:
    box-shadow 0.15s ease,
    background 0.15s ease;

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

/* 搜索提交：右端透明圆形图标钮，hover 浅灰底（同顶栏搜索提交钮） */
.rating-page__search-go {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin-right: 2px;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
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
  transition:
    background 0.15s ease,
    color 0.15s ease;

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

  /* 评分徽章降重：软底 + 主色字，覆盖打分域全局的主色实心映射，缩小到 40px 内 */
  --hp-score-bg: var(--accent-soft);
  --hp-score-fg: var(--accent);

  :deep(.hp-rating-card__score) {
    min-width: 40px;
    height: 40px;
    padding: 0 7px;
  }

  :deep(.hp-rating-card__score-num) {
    font-size: 15px;
  }

  /* 整行卡消缝：去掉点赞列左侧分割线与全局按钮自带的胶囊圆弧，
     避免点赞列被读成贴在卡外的独立小药丸 */
  :deep(.hp-rating-card__like) {
    border-left: none;
    border-radius: 0;
  }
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
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

/* 移动端：分区筛选 chips 并入全站筛选语言（默认灰底填充、激活主色 soft 底主色字；
   基础规则是 PC 方言「透明底 + 灰底激活」。媒体查询置于所有基础规则之后） */
@media screen and (max-width: 768px) {
  .rating-cat-pill {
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
}
</style>
