<script setup lang="ts">
import type { ShopProduct } from '@/api/shop/types'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getShopProductDetail } from '@/api/shop'
import { deleteShopProduct, markShopProductSold } from '@/api/shop/mutations'
import { showImg } from '@/components/ImageShower'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'
import { getSellerName } from '@/utils/sellerNameMapper'
import { strHandler } from '@/utils/strHandler'

defineOptions({ name: 'ProductView' })

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

const product = ref<ShopProduct | null>(null)
const sellerLabel = ref('')
const imageIndex = ref(0)
const loading = ref(true)

const isOwner = computed(() => product.value && product.value.SellerID === userInfo.userID)
const canBuy = computed(() => product.value && !product.value.ISSold)
const hasImages = computed(() => (product.value?.Photos?.length ?? 0) > 0)

function formatTime(t?: string) {
  if (!t)
    return ''
  const d = new Date(t)
  if (Number.isNaN(d.getTime()))
    return t
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

async function loadDetail() {
  const id = Number(route.params.ProductID)
  if (!Number.isFinite(id) || id <= 0) {
    router.replace('/shop')
    return
  }
  loading.value = true
  try {
    const detail = await getShopProductDetail(id)
    if (!detail) {
      showMsg('商品不存在')
      router.replace('/shop')
      return
    }
    product.value = detail
    imageIndex.value = 0
    if (detail.SellerID > 0) {
      try {
        sellerLabel.value = await getSellerName(detail.SellerID)
      }
      catch {
        sellerLabel.value = detail.Seller || '卖家'
      }
    }
    else {
      sellerLabel.value = detail.Seller || '匿名卖家'
    }
  }
  finally {
    loading.value = false
  }
}

function chatWithSeller(anonymous: boolean) {
  if (!canBuy.value || !product.value?.SellerID)
    return
  router.push({
    path: '/messages',
    query: {
      tab: 'chat',
      user: String(product.value.SellerID),
      ...(anonymous ? { anonymous: '1' } : {}),
    },
  })
}

async function markSold() {
  if (!product.value || !confirm('确认标记为已售出？'))
    return
  if (await markShopProductSold(product.value.ProductID)) {
    product.value.ISSold = true
    showMsg('已标记售出')
  }
  else {
    showMsg('操作失败')
  }
}

async function removeProduct() {
  if (!product.value || !confirm('确定删除该商品？'))
    return
  if (await deleteShopProduct(product.value.ProductID)) {
    showMsg('已删除')
    router.push('/shop/myproducts')
  }
  else {
    showMsg('删除失败')
  }
}

function onImageClick(event: MouseEvent) {
  const el = event.target as HTMLElement
  if (el?.tagName === 'IMG' && product.value?.Photos?.length) {
    const url = product.value.Photos[imageIndex.value]
    if (url)
      showImg(strHandler('postImg', url))
  }
}

onMounted(loadDetail)
watch(() => route.params.ProductID, loadDetail)
</script>

<template>
  <div
    class="shop-zone shop-detail"
    :class="{ 'shop-detail--sold': product?.ISSold }"
    @click="onImageClick"
  >
    <header class="shop-detail__nav">
      <button type="button" class="shop-detail__back" aria-label="返回" @click="router.back()">
        <Icon icon="tabler:arrow-left" width="18" height="18" />
      </button>
      <span class="shop-detail__nav-title">商品详情</span>
    </header>

    <div v-if="loading" class="shop-detail__loading">
      <Icon icon="tabler:loader-2" width="20" height="20" class="shop-detail__spin" aria-hidden="true" />
      <span>加载中…</span>
    </div>

    <template v-else-if="product">
      <article class="shop-detail__card">
        <div v-if="hasImages" class="shop-detail__gallery">
          <div class="shop-detail__main-wrap">
            <img
              :src="product.Photos[imageIndex]"
              :alt="product.Name"
              class="shop-detail__main-img"
            >
            <span v-if="product.ISSold" class="shop-detail__sold-tag">已售出</span>
          </div>
          <div v-if="product.Photos.length > 1" v-scroll-fade class="shop-detail__thumbs" style="--xfade-bg: var(--color-bg)">
            <button
              v-for="(url, i) in product.Photos"
              :key="i"
              type="button"
              class="shop-detail__thumb"
              :class="{ 'shop-detail__thumb--on': i === imageIndex }"
              @click.stop="imageIndex = i"
            >
              <img :src="url.replace('/uploads/', '/resized/')" alt="">
            </button>
          </div>
        </div>
        <div v-else class="shop-detail__no-img">
          <Icon icon="tabler:photo-off" width="36" height="36" aria-hidden="true" />
        </div>

        <h1 class="shop-detail__title">
          {{ product.Name }}
        </h1>
        <p class="shop-detail__price">
          <span class="shop-detail__price-cur">¥</span>{{ product.Price }}
        </p>
        <p class="shop-detail__meta">
          <span>{{ sellerLabel }}</span>
          <span>{{ formatTime(product.PostTime) }}</span>
        </p>
        <div class="shop-detail__desc">
          {{ product.Description }}
        </div>
      </article>

      <footer class="shop-detail__actions">
        <template v-if="isOwner">
          <button
            type="button"
            class="shop-detail__btn"
            :disabled="product.ISSold"
            @click="markSold"
          >
            标记售出
          </button>
          <button type="button" class="shop-detail__btn shop-detail__btn--danger" @click="removeProduct">
            删除
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="shop-detail__btn shop-detail__btn--primary"
            :disabled="!canBuy"
            @click="chatWithSeller(false)"
          >
            私聊卖家
          </button>
          <button
            type="button"
            class="shop-detail__btn"
            :disabled="!canBuy"
            @click="chatWithSeller(true)"
          >
            匿名私聊
          </button>
        </template>
      </footer>
    </template>
  </div>
</template>

<style scoped lang="scss">
/* 商品详情：720px 内容列 + 通用内容卡 */
.shop-detail {
  max-width: 720px;
  margin: 0 auto;
  padding: 4px 0 12px;
  color: var(--color-text);
}

/* 顶部导航：返回圆钮 + 页面标题 */
.shop-detail__nav {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.shop-detail__back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.shop-detail__nav-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text);
}

.shop-detail__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 160px;
  font-size: 13px;
  color: var(--color-text-muted);
}

.shop-detail__spin {
  animation: shop-detail-spin 0.8s linear infinite;
}

@keyframes shop-detail-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 详情内容卡：白底 + 1px 边框 + 大圆角 */
.shop-detail__card {
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
}

.shop-detail__gallery {
  margin-bottom: 12px;
}

.shop-detail__main-wrap {
  position: relative;
  border-radius: var(--radius-md);
  overflow: hidden;
  /* 隔离子元素 transform，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

.shop-detail__main-img {
  display: block;
  width: 100%;
  max-height: 400px;
  object-fit: contain;
  background: var(--color-skeleton);
}

/* 已售出角标：点缀红胶囊浮于主图 */
.shop-detail__sold-tag {
  position: absolute;
  left: 10px;
  bottom: 10px;
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  color: var(--color-like);
  background: var(--color-like-soft);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border-radius: var(--radius-full);
}

.shop-detail__thumbs {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.shop-detail__thumb {
  flex: 0 0 52px;
  height: 52px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--color-skeleton);
  box-shadow: 0 0 0 1.5px transparent;
  transition: box-shadow 0.15s ease;

  &--on {
    box-shadow: 0 0 0 1.5px var(--accent);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.shop-detail__no-img {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 180px;
  margin-bottom: 12px;
  border-radius: var(--radius-md);
  background: var(--color-skeleton);
  color: var(--color-text-muted);
}

/* 信息区文字层级 */
.shop-detail__title {
  margin: 0 0 6px;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.shop-detail__price {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 800;
  color: var(--shop-price);
  line-height: 1.2;
}

.shop-detail__price-cur {
  font-size: 15px;
  font-weight: 700;
  margin-right: 1px;
}

.shop-detail__meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.shop-detail__desc {
  font-size: 14px;
  line-height: 1.6;
  color: var(--color-text);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 底部操作：胶囊按钮，主操作主色、危险操作红 */
.shop-detail__actions {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin-top: 10px;
}

.shop-detail__btn {
  flex: 1 1 0;
  min-width: 0;
  padding: 10px 12px;
  white-space: nowrap;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 14px;
  font-weight: 600;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--primary {
    background: var(--color-primary);
    color: var(--color-button);

    &:hover:not(:disabled) {
      background: var(--accent-hover);
      color: var(--color-button);
    }
  }

  &--danger {
    background: var(--color-error-soft);
    color: var(--color-error);

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--color-error) 18%, transparent);
      color: var(--color-error);
    }
  }
}

/* 已售出态：图片去饱和、正文弱化 */
.shop-detail--sold .shop-detail__main-img,
.shop-detail--sold .shop-detail__thumb img {
  filter: grayscale(0.85) brightness(0.72);
}

.shop-detail--sold .shop-detail__title,
.shop-detail--sold .shop-detail__desc,
.shop-detail--sold .shop-detail__meta {
  color: var(--color-text-secondary);
}

.shop-detail--sold .shop-detail__price {
  color: var(--color-text-secondary);
  font-weight: 600;
}
</style>
