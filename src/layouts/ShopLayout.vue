<script lang="ts" setup>
import type { Ref } from 'vue'
import { computed, defineAsyncComponent, inject } from 'vue'
import { useRoute } from 'vue-router'
import ShopNavTabs from '@/components/shop/ShopNavTabs.vue'

const ShopSidebar = defineAsyncComponent(
  () => import('@/components/ShopSidebar.vue'),
)

const route = useRoute()
const isPC = inject('isPC') as Ref<boolean>

const showShopChrome = computed(() => {
  const p = route.path
  return p === '/shop'
    || p === '/shop/myproducts'
    || p.startsWith('/shop/productdetail')
    || p === '/shop/sale'
})

const showPcSidebar = computed(() => isPC.value && showShopChrome.value)
const showMobileNav = computed(() => !isPC.value && showShopChrome.value)
</script>

<template>
  <div class="shop-layout shop-zone">
    <aside v-if="showPcSidebar" class="shop-layout__aside" aria-label="商城侧栏">
      <ShopSidebar />
    </aside>
    <div class="shop-layout__main">
      <ShopNavTabs v-if="showMobileNav" class="shop-layout__tabs" />
      <div class="shop-layout__scroll">
        <RouterView />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 商城骨架：PC 左侧栏 + 内容列；移动端顶部胶囊导航 + 全宽内容 */
.shop-layout {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 4px 12px 12px;
  box-sizing: border-box;
}

/* 二级侧栏：贴边通栏列表（样式在 ShopSidebar 内），宽 200 紧贴主侧栏 */
.shop-layout__aside {
  flex: 0 0 200px;
  position: sticky;
  top: 12px;
  align-self: flex-start;
  min-width: 0;
}

/* 主列：放宽到 1200 居中，商品网格随宽度自动填充列数；
   详情/发布页自带 720 内容列，在该列内继续居中 */
.shop-layout__main {
  flex: 1;
  min-width: 0;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
}

/* 吸顶导航带：负边距通栏铺页面底色，胶囊导航条悬浮其上 */
.shop-layout__tabs {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 3;
  margin: 0 -12px 8px;
  padding: 8px 12px 6px;
  background: var(--color-bg);
}

@media screen and (max-width: 768px) {
  .shop-layout {
    padding: 2px 10px 10px;
  }

  .shop-layout__tabs {
    margin: 0 -10px 8px;
    padding: 6px 10px;
  }
}

.shop-layout__scroll {
  flex: 1;
  min-width: 0;
  width: 100%;
}
</style>
