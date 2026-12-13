<script setup lang="ts">
import type { ShopProduct } from '@/api/shop/types'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getShopCarousel, getShopProducts } from '@/api/shop'
import ShopHeroCarousel from '@/components/shop/ShopHeroCarousel.vue'
import ShopProductCard from '@/components/shop/ShopProductCard.vue'

defineOptions({ name: 'ShopView' })

const PRICE_RANGES = [
  { value: '', label: '全部' },
  { value: '0-20', label: '≤20' },
  { value: '0-50', label: '≤50' },
  { value: '0-100', label: '≤100' },
  { value: '0-500', label: '≤500' },
  { value: '500-1000000', label: '500+' },
] as const

const MY_STATUS = [
  { value: '', label: '全部' },
  { value: 'onsale', label: '在售' },
  { value: 'sold', label: '已售出' },
] as const

const route = useRoute()
const router = useRouter()

const isMain = computed(() => route.name === 'Shop' || /^\/shop\/?$/.test(route.path))
const products = ref<ShopProduct[]>([])
const carouselUrls = ref<string[]>([])
const searchKeyword = ref('')
const priceRange = ref('')
const myStatus = ref('')
const loading = ref(true)

const filteredProducts = computed(() => {
  let list = products.value
  if (!isMain.value) {
    if (myStatus.value === 'onsale')
      list = list.filter(p => !p.ISSold)
    else if (myStatus.value === 'sold')
      list = list.filter(p => p.ISSold)
  }
  else if (priceRange.value) {
    const [min, max] = priceRange.value.split('-')
    const minPrice = Number.parseInt(min, 10)
    list = list.filter((p) => {
      if (!max || max === '1000000' || max === '+')
        return p.Price >= minPrice
      const maxPrice = Number.parseInt(max, 10)
      return p.Price >= minPrice && p.Price <= maxPrice
    })
  }
  return list
})

const statsText = computed(() => {
  const n = products.value.length
  const onsale = products.value.filter(p => !p.ISSold).length
  if (isMain.value)
    return `在售 ${onsale} 件`
  return `共 ${n} 件 · 在售 ${onsale}`
})

/* 仅用于空态展示：有搜索词但无结果时展示"没有找到相关商品" */
const hasSearchText = computed(() => searchKeyword.value.trim() !== '')

async function loadProducts() {
  loading.value = true
  try {
    products.value = await getShopProducts({
      searchsort: isMain.value ? 'home' : 'history',
      searchinfo: searchKeyword.value.trim(),
      limit: 80,
    })
    if (isMain.value)
      carouselUrls.value = await getShopCarousel()
  }
  finally {
    loading.value = false
  }
}

onMounted(loadProducts)
watch(() => route.path, () => {
  if (route.path === '/shop' || route.path === '/shop/myproducts')
    loadProducts()
})
</script>

<template>
  <div class="shop-zone shop-page">
    <!-- 页头：标题 + 统计 + 发布（全站唯一的红色发布钮体系） -->
    <header class="shop-page__head">
      <div class="shop-page__head-text">
        <h1 class="shop-page__title">
          {{ isMain ? '逛逛好物' : '我的商品' }}
        </h1>
        <p class="shop-page__sub">
          {{ statsText }}
        </p>
      </div>
      <button type="button" class="shop-page__publish" @click="router.push('/shop/sale')">
        <Icon icon="tabler:plus" width="14" height="14" aria-hidden="true" />
        <span>发布</span>
      </button>
    </header>

    <section class="shop-page__hero">
      <ShopHeroCarousel v-if="isMain" :urls="carouselUrls" />
      <div v-else class="shop-page__hero-placeholder">
        <Icon icon="tabler:package" width="22" height="22" aria-hidden="true" />
        <span>管理你发布的商品</span>
      </div>
    </section>

    <!-- 胶囊搜索框（对齐顶栏搜索）：标签灰底、聚焦主色描边，搜索钮并入胶囊右端 -->
    <div class="shop-page__search">
      <input
        v-model="searchKeyword"
        type="search"
        :placeholder="isMain ? '搜索商品名或描述' : '搜索我的商品'"
        @keydown.enter="loadProducts"
      >
      <button type="button" class="shop-page__search-go" aria-label="搜索" @click="loadProducts">
        <Icon icon="tabler:search" width="18" height="18" aria-hidden="true" />
      </button>
    </div>

    <!-- 频道式筛选 chips：选中态浅灰胶囊 -->
    <nav v-scroll-fade class="shop-page__chips" style="--xfade-bg: var(--shop-bg)" role="group" :aria-label="isMain ? '价格筛选' : '状态筛选'">
      <template v-if="isMain">
        <button
          v-for="r in PRICE_RANGES"
          :key="r.value"
          type="button"
          class="shop-page__chip"
          :class="{ 'shop-page__chip--on': priceRange === r.value }"
          @click="priceRange = r.value"
        >
          {{ r.label }}
        </button>
      </template>
      <template v-else>
        <button
          v-for="s in MY_STATUS"
          :key="s.value"
          type="button"
          class="shop-page__chip"
          :class="{ 'shop-page__chip--on': myStatus === s.value }"
          @click="myStatus = s.value"
        >
          {{ s.label }}
        </button>
      </template>
    </nav>

    <div v-if="loading" class="shop-page__state">
      <Icon icon="tabler:loader-2" class="shop-page__spin" width="20" height="20" aria-hidden="true" />
      <span>加载中…</span>
    </div>

    <!-- 搜索无结果：居中弱化空态 -->
    <div v-else-if="filteredProducts.length === 0 && hasSearchText" class="shop-page__state shop-page__state--search">
      <Icon icon="tabler:search" width="36" height="36" aria-hidden="true" />
      <p>没有找到相关商品</p>
    </div>

    <div v-else-if="filteredProducts.length === 0" class="shop-page__state shop-page__state--empty">
      <Icon :icon="isMain ? 'tabler:mood-empty' : 'tabler:package-off'" width="36" height="36" aria-hidden="true" />
      <p>{{ isMain ? '暂无在售商品' : '还没有发布商品' }}</p>
      <button type="button" class="shop-page__state-cta" @click="router.push('/shop/sale')">
        去发布
      </button>
    </div>

    <div v-else class="shop-page__list">
      <ShopProductCard
        v-for="p in filteredProducts"
        :key="p.ProductID"
        :product="p"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.shop-page {
  width: 100%;
  padding: 2px 0 8px;
  box-sizing: border-box;
  color: var(--color-text);
}

/* 页头 */
.shop-page__head {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.shop-page__head-text {
  flex: 1;
  min-width: 0;
}

.shop-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-page__sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--color-text-muted);
  white-space: nowrap;
}

/* 发布按钮：全站发布类红色胶囊 */
.shop-page__publish {
  flex-shrink: 0;
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 3px;
  padding: 7px 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-to-post-bg);
  color: var(--color-to-post);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  transition: opacity 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-to-post-bg);
    color: var(--color-to-post);
    opacity: 0.9;
  }
}

/* 轮播 / 占位 */
.shop-page__hero {
  margin-bottom: 8px;

  :deep(.shop-hero) {
    margin-bottom: 0;
  }
}

.shop-page__hero-placeholder {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 120px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--color-card);
  color: var(--color-text-muted);
  font-size: 13px;
  white-space: nowrap;
}

/* 胶囊搜索框（参照顶栏搜索）：灰底无边框，聚焦主色描边；搜索钮并入右端 */
.shop-page__search {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  height: 40px;
  margin-bottom: 10px;
  padding: 0 5px 0 16px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.shop-page__search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  font-size: 14px;
  color: var(--color-text);
  background: transparent;

  &::placeholder {
    color: var(--color-text-muted);
  }

  /* 去掉原生搜索框的清除/装饰样式 */
  &::-webkit-search-cancel-button,
  &::-webkit-search-decoration {
    -webkit-appearance: none;
    appearance: none;
  }
}

/* 右端搜索钮：透明图标钮，hover 浅灰底（与顶栏搜索提交钮同语言） */
.shop-page__search-go {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

/* 频道式筛选 chips：默认透明底灰字，激活浅灰胶囊 */
.shop-page__chips {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  margin-bottom: 10px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.shop-page__chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 6px 15px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  white-space: nowrap;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--on,
  &--on:hover {
    color: var(--color-text);
    background: var(--color-tag-bg);
    font-weight: 700;
  }
}

/* 加载 / 空状态 */
.shop-page__state {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 96px;
  padding: 12px;
  color: var(--color-text-muted);
  font-size: 13px;
}

.shop-page__state--search {
  flex-direction: column;
  flex-wrap: wrap;
  gap: 10px;
  padding: 36px 16px;

  p {
    margin: 0;
    font-size: 14px;
    color: var(--color-text-muted);
  }
}

.shop-page__state--empty {
  flex-direction: column;
  flex-wrap: wrap;
  gap: 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
  padding: 28px 16px;

  p {
    margin: 0;
    font-size: 14px;
    color: var(--color-text-secondary);
  }
}

.shop-page__state-cta {
  margin-top: 4px;
  padding: 8px 20px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-to-post-bg);
  color: var(--color-to-post);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;

  &:hover:not(:disabled) {
    background: var(--color-to-post-bg);
    color: var(--color-to-post);
    opacity: 0.9;
  }
}

.shop-page__spin {
  animation: shop-spin 0.8s linear infinite;
}

@keyframes shop-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 商品卡网格：响应式自动填充（240 起），窄屏兜底 min(240px, 100%) 防溢出；
   间距对齐信息流节奏（移动端列 8 行 10），移动端保持双列 */
.shop-page__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 16px;
}

@media screen and (max-width: 560px) {
  .shop-page__list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 8px;
  }
}

/* 移动端：筛选 chips 并入全站筛选语言（默认灰底填充、激活主色 soft 底主色字；
   基础规则是 PC 方言「透明底 + 灰底激活」。媒体查询置于所有基础规则之后） */
@media screen and (max-width: 768px) {
  .shop-page__chip {
    background: var(--color-tag-bg);

    &:hover {
      background: var(--color-hover);
    }

    &--on,
    &--on:hover {
      background: var(--accent-soft);
      color: var(--accent);
    }
  }
}
</style>
