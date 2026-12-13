<script setup lang="ts">
import type { PublicVideo } from '@/types/video'
import BilibiliVideoPlayer from './BilibiliVideoPlayer.vue'
import SelfHostedVideoPlayer from './SelfHostedVideoPlayer.vue'

defineProps<{
  video: PublicVideo
}>()

defineEmits<{
  play: []
}>()
</script>

<template>
  <div class="video-player">
    <BilibiliVideoPlayer
      v-if="video.sourceType === 'bilibili' && video.bilibiliBVID"
      :bvid="video.bilibiliBVID"
      @play="$emit('play')"
    />
    <SelfHostedVideoPlayer
      v-else-if="video.sourceType === 'mp4' || video.sourceType === 'hls'"
      :video="video"
      @play="$emit('play')"
    />
    <div v-else class="video-player__failed" role="status">
      <p>暂不支持播放此视频</p>
      <a
        v-if="video.externalPageURL"
        :href="video.externalPageURL"
        target="_blank"
        rel="noopener noreferrer"
      >打开来源页面</a>
    </div>
  </div>
</template>

<style scoped>
/* 播放器外壳：大圆角 + 黑底（视频 letterbox 装饰黑） */
.video-player {
  overflow: hidden;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-lg);
  background: #000;
  /* 隔离子元素，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

.video-player__failed {
  display: grid;
  place-items: center;
  gap: 12px;
  width: 100%;
  height: 100%;
  color: #fff;
  text-align: center;
  background: rgba(0, 0, 0, 0.85);
}

.video-player__failed p {
  margin: 0;
  font-size: 14px;
}

.video-player__failed a {
  color: var(--accent);
  font-size: 13px;
  text-decoration: none;
}

.video-player__failed a:hover {
  text-decoration: underline;
}
</style>
