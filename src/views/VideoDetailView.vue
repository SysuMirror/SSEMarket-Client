<script setup lang="ts">
import type { PublicVideo } from '@/types/video'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { getVideo } from '@/api/video/getVideos'
import { recordVideoPlayed } from '@/api/video/recordPlayed'
import VideoPlayer from '@/components/video/VideoPlayer.vue'

defineOptions({
  name: 'VideoDetailView',
})

const props = defineProps<{
  videoID: string
}>()

const video = ref<PublicVideo>()
const isLoading = ref(true)
const error = ref('')
let playRecorded = false

const videoID = Number(props.videoID)

const publishDate = computed(() => {
  if (!video.value?.publishedAt)
    return ''
  return new Date(video.value.publishedAt).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
})

async function loadVideo() {
  if (!Number.isInteger(videoID) || videoID <= 0) {
    error.value = '视频不存在'
    isLoading.value = false
    return
  }

  isLoading.value = true
  error.value = ''
  try {
    video.value = await getVideo(videoID)
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '视频不存在'
  }
  finally {
    isLoading.value = false
  }
}

async function onPlayed() {
  if (playRecorded)
    return
  playRecorded = true
  try {
    await recordVideoPlayed(videoID)
  }
  catch {
    playRecorded = false
  }
}

onMounted(loadVideo)
</script>

<template>
  <div class="video-detail">
    <RouterLink class="video-detail__back" to="/video">
      <Icon icon="tabler:arrow-left" width="16" height="16" aria-hidden="true" />
      返回视频
    </RouterLink>

    <div v-if="isLoading" class="video-detail__state" aria-live="polite">
      加载中…
    </div>
    <div v-else-if="error || !video" class="video-detail__state" aria-live="assertive">
      {{ error || '视频不存在' }}
    </div>
    <template v-else>
      <VideoPlayer :video="video" @play="onPlayed" />
      <div class="video-detail__meta">
        <h1>{{ video.title }}</h1>
        <div class="video-detail__meta-row">
          <span>{{ video.sourceType === 'bilibili' ? 'B站视频' : '本站视频' }}</span>
          <span v-if="publishDate">{{ publishDate }}</span>
          <a
            v-if="video.sourceType === 'bilibili' && video.externalPageURL"
            :href="video.externalPageURL"
            target="_blank"
            rel="noopener noreferrer"
          >去B站观看</a>
        </div>
        <p v-if="video.description" class="video-detail__description">
          {{ video.description }}
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.video-detail {
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 0 2px 44px;
  box-sizing: border-box;
  color: var(--color-text);
}

/* 返回入口：胶囊 hover */
.video-detail__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  padding: 6px 12px 6px 8px;
  border-radius: var(--radius-full);
  color: var(--color-text-secondary);
  font-size: 13px;
  text-decoration: none;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.video-detail__back:hover {
  background: var(--color-hover);
  color: var(--color-text);
}

.video-detail__state {
  display: grid;
  place-items: center;
  min-height: 300px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  color: var(--color-text-muted);
  font-size: 14px;
}

.video-detail__meta {
  margin-top: 18px;
}

.video-detail__meta h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.35;
  color: var(--color-text);
}

.video-detail__meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-top: 10px;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.video-detail__meta-row a {
  color: var(--accent);
  text-decoration: none;
}

.video-detail__meta-row a:hover {
  text-decoration: underline;
}

.video-detail__description {
  margin: 16px 0 0;
  padding-top: 16px;
  border-top: 1px solid var(--color-hr);
  color: var(--color-text);
  font-size: 14px;
  line-height: 1.7;
  white-space: pre-line;
}

@media (max-width: 640px) {
  .video-detail {
    padding: 0 0 36px;
  }

  .video-detail__meta h1 {
    font-size: 18px;
  }
}
</style>
