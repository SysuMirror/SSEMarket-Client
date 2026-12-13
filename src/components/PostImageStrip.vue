<script setup lang="ts">
import type { Post } from '@/types/post'
import { computed } from 'vue'
import { showImg } from '@/components/ImageShower'
import { extractPostImages } from '@/utils/postImages'

const props = defineProps<{ post: Post }>()

/** 直接渲染，不再等待全部图片预加载完成；加载失败的单图由浏览器占位，不阻塞整条信息流。 */
const images = computed(() => extractPostImages(props.post.Content || '', props.post.Photos))

function onImageError(event: Event) {
  const image = event.target as HTMLImageElement
  image.style.visibility = 'hidden'
}
</script>

<template>
  <div v-if="images.length" class="post-image-strip">
    <img
      v-for="(url, index) in images"
      :key="url"
      :src="url"
      :alt="post.Title"
      loading="lazy"
      decoding="async"
      role="button"
      tabindex="0"
      @error="onImageError"
      @click.stop="showImg(images, index)"
      @keydown.enter.stop="showImg(images, index)"
    >
  </div>
</template>

<style scoped>
.post-image-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 12px 0;
}

.post-image-strip img,
.post-image-strip--loading span {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
  background: var(--nova-surface-2, #f1f5f9);
}

.post-image-strip--loading span {
  background: linear-gradient(
    90deg,
    var(--nova-surface-2, #f1f5f9),
    var(--nova-surface-3, #e2e8f0),
    var(--nova-surface-2, #f1f5f9)
  );
  background-size: 200% 100%;
  animation: post-image-shimmer 1.4s infinite linear;
}

@keyframes post-image-shimmer {
  to {
    background-position: -200% 0;
  }
}
</style>
