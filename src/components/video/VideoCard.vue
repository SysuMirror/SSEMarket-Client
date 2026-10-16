<script setup lang="ts">
import type { PublicVideo } from '@/types/video'
import { computed } from 'vue'

defineOptions({
  name: 'VideoCard',
})

const props = defineProps<{
  video: PublicVideo
}>()

const duration = computed(() => {
  const total = Math.max(0, Math.floor(props.video.durationSec))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0)
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${minutes}:${String(seconds).padStart(2, '0')}`
})

const publishDate = computed(() => {
  if (!props.video.publishedAt)
    return ''
  return new Date(props.video.publishedAt).toLocaleDateString('zh-CN')
})

const sourceLabel = computed(() =>
  props.video.sourceType === 'bilibili' ? 'B站视频' : '本站视频',
)
</script>

<template>
  <RouterLink class="video-card" :to="`/video/${video.videoID}`">
    <div class="video-card__cover">
      <img
        v-if="video.coverURL"
        :src="video.coverURL"
        :alt="video.title"
        loading="lazy"
        decoding="async"
      >
      <span class="video-card__badge video-card__badge--duration">{{ duration }}</span>
      <span class="video-card__badge video-card__badge--source">{{ sourceLabel }}</span>
    </div>
    <div class="video-card__body">
      <h3 class="video-card__title">{{ video.title }}</h3>
      <p v-if="publishDate" class="video-card__date">
        {{ publishDate }}
      </p>
    </div>
  </RouterLink>
</template>

<style scoped>
/* 视频卡：与信息流笔记卡同语言（封面圆角 12、标题 2 行、角标黑底白字） */
.video-card {
  display: block;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;

  &:active {
    opacity: 0.82;
  }
}

.video-card__cover {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-skeleton);
  /* 隔离子元素 transform，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

.video-card__cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s ease;
}

@media (hover: hover) {
  .video-card:hover .video-card__cover img {
    transform: scale(1.04);
  }
}

/* 角标：黑底白字毛玻璃 pill（亮暗通用） */
.video-card__badge {
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 12px;
  line-height: 1.4;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.video-card__badge--duration {
  right: 8px;
  bottom: 8px;
  font-variant-numeric: tabular-nums;
}

.video-card__badge--source {
  top: 8px;
  left: 8px;
}

.video-card__body {
  padding: 8px 2px 0;
  min-width: 0;
}

.video-card__title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  margin: 0;
  color: var(--color-text);
  font-size: 14px;
  line-height: 1.45;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.video-card__date {
  margin: 4px 0 0;
  color: var(--color-text-muted);
  font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .video-card__cover img {
    transition: none;
  }

  .video-card:hover .video-card__cover img {
    transform: none;
  }
}
</style>
