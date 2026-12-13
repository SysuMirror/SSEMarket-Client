<script lang="ts" setup>
import { strHandler } from '@/utils/strHandler'

defineProps<{
  photos: string
}>()
</script>

<template>
  <div
    class="imgs"
  >
    <!-- 图片路径由|分割 -->
    <!-- 为了支持旧版的帖子, 这里新版帖子不会再有Photos了 -->
    <img
      v-for="img in strHandler('img', photos)"
      :key="img"
      :src="img"
      loading="lazy"
      decoding="async"
    >
  </div>
</template>

<style lang="scss">
/* 旧版帖子图片栅格：等比缩略占位，加载前给骨架底 */
.imgs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.imgs img {
  width: 100px;
  height: 100px;
  margin: 0;
  border-radius: var(--radius-md);
  background: var(--color-skeleton);
  object-fit: cover;
}
</style>
