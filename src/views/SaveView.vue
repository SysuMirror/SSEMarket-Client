<script setup lang="ts">
import {
  onMounted,
} from 'vue'

import PostList from '@/components/PostList.vue'
import { usePostListCache } from '@/composables/usePostListCache'
import { usePostView } from '@/composables/usePostView'
import { setWindowScrollY } from '@/utils/windowScroll'

defineOptions({
  name: 'SaveView',
})

const view = usePostView()
const { posts, hasMore, isLoading, update, initialize } = view

usePostListCache(view)

onMounted(async () => {
  setWindowScrollY(0)
  await initialize('收藏')
})
</script>

<template>
  <!-- 根元素双写 save-page 类：布局层 .content:not(.content--layout-fill) > *
       会把子页压回 max-width:100%，配合样式里 div.save-page.save-page 的更高特异性压回 1480px -->
  <div class="save-page save-page">
    <h2 class="save-page__title">
      收藏
    </h2>
    <PostList :posts="posts" :is-loading="isLoading" :has-more="hasMore" @bottom="update" />
  </div>
</template>

<style scoped lang="scss">
/* 双写类名 + 元素前缀提高特异性（编译后 0,3,1）：布局层 .content:not(.content--layout-fill) > *
   为 (0,3,0)，且布局与视图的样式注入顺序随异步 chunk 加载快慢波动，
   同特异性按顺序决胜不可靠，这里必须严格更高才能确保 1480px 列宽生效 */
div.save-page.save-page {
  width: 100%;
  max-width: 1480px;
  min-width: 0;
  margin: 0 auto;
  padding: 0;
  box-sizing: border-box;
  color: var(--color-text);
}

/* 页面标题：20px/800，与全站页头层级一致 */
.save-page__title {
  margin: 0;
  padding: 2px 2px 10px;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}
</style>
