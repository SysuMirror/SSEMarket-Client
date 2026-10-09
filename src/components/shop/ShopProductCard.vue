<script setup lang="ts">
import type { ShopProduct } from '@/api/shop/types'
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import { RouterLink } from 'vue-router'
import { shopProductPath } from '@/utils/shopRoute'

defineProps<{
  product: ShopProduct
}>()

/* 封面破图兜底：加载失败时与无图一样显示弱化占位（纯视觉，不改数据） */
const coverError = ref(false)
</script>

<template>
  <!-- 信息流式商品卡：封面 + 两行标题 + 卖家行 + 红色价格，样式在 shop-zone.scss -->
  <RouterLink
    class="shop-product-card"
    :class="{ 'shop-product-card--sold': product.ISSold }"
    :to="shopProductPath(product.ProductID)"
  >
    <div class="shop-product-card__cover">
      <img
        v-if="product.Photos?.[0] && !coverError"
        :src="product.Photos[0]"
        :alt="product.Name"
        loading="lazy"
        @error="coverError = true"
      >
      <span v-else class="shop-product-card__cover-empty" aria-hidden="true">
        <Icon icon="tabler:photo" width="24" height="24" />
      </span>
      <span v-if="product.ISSold" class="shop-product-card__sold-badge">已售出</span>
    </div>
    <div class="shop-product-card__body">
      <h3 class="shop-product-card__name">
        {{ product.Name }}
      </h3>
      <p class="shop-product-card__desc">
        {{ product.Description }}
      </p>
      <div class="shop-product-card__seller">
        <span class="shop-product-card__seller-avatar" aria-hidden="true">
          <Icon icon="tabler:user" width="11" height="11" />
        </span>
        <span class="shop-product-card__seller-name">{{ product.Seller || '匿名卖家' }}</span>
      </div>
      <div class="shop-product-card__meta">
        <span class="shop-product-card__price">¥{{ product.Price }}</span>
      </div>
    </div>
  </RouterLink>
</template>
