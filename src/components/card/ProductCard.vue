<script setup lang="ts">
import type { Product } from '@/api/shop/getProducts'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { showImg } from '@/components/ImageShower'
import { getSellerName } from '@/utils/sellerNameMapper'
import { strHandler } from '@/utils/strHandler'

interface Props {
  product: Product
  layoutMode?: 'grid' | 'list'
}

const props = withDefaults(defineProps<Props>(), {
  layoutMode: 'grid',
})

const emit = defineEmits<{
  viewDetail: [product: Product]
}>()

// 响应式数据
const imageLoading = ref(true)
const imageError = ref(false)
const sellerName = ref<string>('')

// 计算属性
const hasImage = computed(() => props.product.Photos && props.product.Photos[0])
const resizedImageUrl = computed(() => {
  if (!hasImage.value)
    return ''
  return props.product.Photos[0].replace('/uploads/', '/resized/')
})

const originalImageUrl = computed(() => {
  if (!hasImage.value)
    return ''
  return strHandler('postImg', props.product.Photos[0])
})

const isSoldOut = computed(() => props.product.ISSold)

// 方法
function viewDetail(): void {
  emit('viewDetail', props.product)
}

function viewOriginalImage(event: MouseEvent): void {
  event.stopPropagation()

  if (hasImage.value) {
    showImg(originalImageUrl.value)
  }
}

function handleImageLoad(): void {
  imageLoading.value = false
  imageError.value = false
}

function handleImageError(): void {
  imageLoading.value = false
  imageError.value = true
}

// 获取卖家名称
async function fetchSellerName(): Promise<void> {
  try {
    // 如果SellerID为0或无效，直接使用默认值
    if (!props.product.SellerID || props.product.SellerID === 0) {
      sellerName.value = props.product.Seller || '匿名用户'
      return
    }

    const name = await getSellerName(props.product.SellerID)
    sellerName.value = name
  }
  catch (error) {
    console.error('获取卖家名称失败:', error)
    // 如果获取失败，使用原始数据或默认值
    sellerName.value = props.product.Seller || (props.product.SellerID ? `用户${props.product.SellerID}` : '匿名用户')
  }
}

// 生命周期钩子
onMounted(() => {
  fetchSellerName()
})
</script>

<template>
  <div
    class="product-card"
    :class="{
      'sold-out': isSoldOut,
      'grid-mode': layoutMode === 'grid',
      'list-mode': layoutMode === 'list',
    }"
  >
    <!-- 网格模式布局 -->
    <template v-if="layoutMode === 'grid'">
      <div class="product-image" @click="viewOriginalImage">
        <!-- 图片加载状态 -->
        <div v-if="imageLoading" class="image-loading">
          <div class="loading-spinner" />
        </div>

        <!-- 商品图片 -->
        <img
          v-if="hasImage && !imageError"
          :src="resizedImageUrl"
          :alt="product.Name"
          class="preserve-orientation"
          loading="lazy" decoding="async"
          @load="handleImageLoad"
          @error="handleImageError"
        >

        <!-- 无图占位 -->
        <div v-else class="image-fallback" aria-hidden="true">
          <Icon icon="tabler:photo" width="28" height="28" />
        </div>

        <!-- 售出标记 -->
        <div v-if="isSoldOut" class="sold-out-mark">
          <span class="sold-out-text">已售出</span>
        </div>

        <!-- 图片错误状态 -->
        <div v-if="imageError" class="image-error">
          <Icon icon="tabler:photo-off" width="24" height="24" class="error-icon" aria-hidden="true" />
          <span class="error-text">图片加载失败</span>
        </div>
      </div>

      <div class="product-info">
        <h3 class="product-name" :title="product.Name">
          {{ product.Name }}
        </h3>
        <p class="product-seller">
          {{ sellerName || product.Seller || (product.SellerID ? `用户${product.SellerID}` : '匿名用户') }}
        </p>
        <div class="product-price">
          <span class="current-price">¥{{ product.Price.toLocaleString() }}</span>
        </div>
        <p class="product-description" :title="product.Description">
          {{ product.Description }}
        </p>
      </div>

      <button
        class="add-to-cart"
        :class="{ 'sold-out-btn': isSoldOut }"
        :disabled="isSoldOut"
        @click="viewDetail"
      >
        {{ isSoldOut ? '已售出' : '查看详情' }}
      </button>
    </template>

    <!-- 列表模式布局 -->
    <template v-else>
      <div class="list-layout-content">
        <div class="list-image-container" @click="viewOriginalImage">
          <!-- 图片加载状态 -->
          <div v-if="imageLoading" class="image-loading">
            <div class="loading-spinner" />
          </div>

          <!-- 商品图片 -->
          <img
            v-if="hasImage && !imageError"
            :src="resizedImageUrl"
            :alt="product.Name"
            class="preserve-orientation"
            loading="lazy" decoding="async"
            @load="handleImageLoad"
            @error="handleImageError"
          >

          <!-- 无图占位 -->
          <div v-else class="image-fallback" aria-hidden="true">
            <Icon icon="tabler:photo" width="24" height="24" />
          </div>

          <!-- 售出标记 -->
          <div v-if="isSoldOut" class="sold-out-mark">
            <span class="sold-out-text">已售出</span>
          </div>

          <!-- 图片错误状态 -->
          <div v-if="imageError" class="image-error">
            <Icon icon="tabler:photo-off" width="22" height="22" class="error-icon" aria-hidden="true" />
            <span class="error-text">图片加载失败</span>
          </div>
        </div>

        <div class="list-info-container">
          <div class="list-main-info">
            <h3 class="product-name" :title="product.Name">
              {{ product.Name }}
            </h3>
            <p class="product-description" :title="product.Description">
              {{ product.Description }}
            </p>
            <p class="product-seller">
              {{ sellerName || product.Seller || (product.SellerID ? `用户${product.SellerID}` : '匿名用户') }}
            </p>
          </div>

          <div class="list-action-container">
            <div class="product-price">
              <span class="current-price">¥{{ product.Price.toLocaleString() }}</span>
            </div>
            <button
              class="add-to-cart"
              :class="{ 'sold-out-btn': isSoldOut }"
              :disabled="isSoldOut"
              @click="viewDetail"
            >
              {{ isSoldOut ? '已售出' : '查看详情' }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
/* 商品卡：向信息流卡片语言看齐（白底 + 1px 边框 + 大圆角 + hover 浮起） */
.product-card {
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 0;
  overflow: hidden;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--color-card-shadow);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

.product-card:hover {
  transform: translateY(-1px);
  box-shadow: var(--color-card-hover-shadow);
}

/* 封面区 */
.product-image {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  background: var(--shop-skeleton-bg, var(--color-skeleton));
  /* 隔离子元素 transform，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

.product-image img,
.list-image-container img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.4s ease;
}

/* 图片方向保持原样 */
.preserve-orientation {
  image-orientation: from-image;
}

@media (hover: hover) {
  .product-card:not(.sold-out):hover .product-image img,
  .product-card:not(.sold-out):hover .list-image-container img {
    transform: scale(1.04);
  }
}

/* 图片加载状态 */
.image-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--shop-skeleton-bg, var(--color-skeleton));
  z-index: 2;
}

.loading-spinner {
  width: 26px;
  height: 26px;
  border: 3px solid var(--color-border-strong);
  border-top-color: var(--color-info);
  border-radius: var(--radius-full);
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 无图 / 加载失败占位 */
.image-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--shop-text-muted, var(--color-text-muted));
}

.image-error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--shop-skeleton-bg, var(--color-skeleton));
  color: var(--shop-text-muted, var(--color-text-muted));
  z-index: 2;
}

.error-icon {
  color: var(--shop-text-muted, var(--color-text-muted));
}

.error-text {
  font-size: 12px;
}

/* 信息区：标题两行 + 卖家灰字 + 红色加粗价格 */
.product-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-grow: 1;
  padding: 12px 14px 6px;
  min-width: 0;
}

.product-name {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-text);
  text-align: left;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.product-seller {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-price {
  display: flex;
  align-items: baseline;
  margin: 2px 0;
}

.current-price {
  font-size: 18px;
  font-weight: 800;
  color: var(--shop-price);
  line-height: 1.2;
}

.product-description {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text-secondary);
  flex-grow: 1;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

/* 查看详情：胶囊主按钮 */
.add-to-cart {
  margin: auto 14px 14px;
  padding: 9px 18px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button);
  font-weight: 600;
  font-size: 13px;
  transition:
    background 0.15s ease,
    transform 0.1s ease;
}

.add-to-cart:hover:not(:disabled) {
  background: var(--accent-hover);
  color: var(--color-button);
}

.add-to-cart:active:not(:disabled) {
  transform: scale(0.97);
}

/* 已售出商品：整体压暗 + 封面去饱和 */
.sold-out {
  opacity: 0.72;
}

.sold-out .product-image img,
.sold-out .list-image-container img {
  filter: grayscale(0.85) brightness(0.72);
}

.sold-out-mark {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
  z-index: 3;
}

.sold-out-text {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 2px;
  padding: 4px 14px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

/* 已售出的禁用按钮 */
.sold-out-btn,
.sold-out-btn:hover:not(:disabled) {
  background: var(--color-tag-bg) !important;
  color: var(--color-text-muted) !important;
  cursor: not-allowed !important;
  opacity: 0.8;
}

/* 列表模式：横向行卡 */
.product-card.list-mode {
  flex-direction: row;
  padding: 12px;
}

.list-layout-content {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-width: 0;
}

.list-image-container {
  position: relative;
  width: 116px;
  height: 116px;
  flex-shrink: 0;
  border-radius: var(--radius-md);
  overflow: hidden;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  background: var(--shop-skeleton-bg, var(--color-skeleton));
  transform: translateZ(0);
}

.list-info-container {
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.list-main-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.list-main-info .product-name {
  font-size: 15px;
  display: block;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.list-main-info .product-description {
  margin: 0;
  flex-grow: 0;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 13px;
}

.list-main-info .product-seller {
  font-size: 12px;
}

.list-action-container {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  flex-shrink: 0;
}

.list-action-container .product-price {
  margin: 0;
}

.list-action-container .current-price {
  font-size: 18px;
}

.list-action-container .add-to-cart {
  margin: 0;
  padding: 8px 18px;
  min-width: 96px;
}

/* 窄屏下列表模式收窄图片，避免溢出 */
@media screen and (max-width: 480px) {
  .list-image-container {
    width: 96px;
    height: 96px;
  }

  .list-layout-content {
    gap: 10px;
  }

  .list-action-container .add-to-cart {
    min-width: 0;
    padding: 8px 14px;
  }
}
</style>
