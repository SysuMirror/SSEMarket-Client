<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { getCoverAudio, SynthesisApiError } from '@/api/music/synthesis'

const props = defineProps<{
  coverId: number
  title?: string
}>()

const audioRef = ref<HTMLAudioElement | null>(null)
const audioSrc = ref('')
const loading = ref(false)
const playing = ref(false)
const error = ref('')
let attempt = 0
let requestSeq = 0
let retryTimer: number | null = null
let disposed = false

function clearRetryTimer() {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
}

function releaseAudio() {
  if (audioSrc.value) {
    URL.revokeObjectURL(audioSrc.value)
    audioSrc.value = ''
  }
  audioRef.value = null
  playing.value = false
}

async function loadAudio() {
  if (loading.value || disposed)
    return
  clearRetryTimer()
  loading.value = true
  error.value = ''
  const seq = ++requestSeq
  try {
    const blob = await getCoverAudio(props.coverId)
    if (disposed || seq !== requestSeq)
      return
    releaseAudio()
    audioSrc.value = URL.createObjectURL(blob)
    await nextTick()
    try {
      await audioRef.value?.play()
    }
    catch {
      // 浏览器拦截自动播放时，原生播放器仍可由用户再次点击。
    }
    attempt = 0
  }
  catch (cause) {
    if (disposed || seq !== requestSeq)
      return
    const message = cause instanceof Error ? cause.message : '音频加载失败'
    if (cause instanceof SynthesisApiError && cause.retryable && attempt < 2) {
      attempt += 1
      retryTimer = window.setTimeout(() => void loadAudio(), 2000)
      return
    }
    error.value = message
  }
  finally {
    if (!disposed && seq === requestSeq)
      loading.value = false
  }
}

async function togglePlayback() {
  if (!audioSrc.value) {
    await loadAudio()
    return
  }
  if (!audioRef.value)
    return
  if (audioRef.value.paused) {
    try {
      await audioRef.value.play()
    }
    catch {
      error.value = '浏览器暂时无法播放，请再次点击试听'
    }
  }
  else {
    audioRef.value.pause()
  }
}

watch(() => props.coverId, () => {
  requestSeq += 1
  attempt = 0
  clearRetryTimer()
  releaseAudio()
  loading.value = false
  error.value = ''
})

onBeforeUnmount(() => {
  disposed = true
  requestSeq += 1
  clearRetryTimer()
  releaseAudio()
})
</script>

<template>
  <div class="cover-player">
    <div class="cover-player__row">
      <button
        type="button"
        class="preview-btn"
        :disabled="loading"
        :aria-label="title ? `试听 ${title}` : '试听作品'"
        @click="togglePlayback"
      >
        <Icon :icon="loading ? 'tabler:loader' : playing ? 'tabler:player-pause-filled' : 'tabler:player-play-filled'" width="18" height="18" />
        {{ loading ? '加载中…' : playing ? '暂停' : audioSrc ? '继续播放' : '试听' }}
      </button>
      <span class="cover-player__hint">仅生成完成后可试听</span>
    </div>

    <audio
      v-if="audioSrc"
      ref="audioRef"
      class="cover-player__audio"
      :src="audioSrc"
      controls
      preload="metadata"
      @play="playing = true"
      @pause="playing = false"
      @ended="playing = false"
      @error="error = '音频播放失败，请重试'"
    />

    <div v-if="error" class="cover-player__error" role="alert">
      <span>{{ error }}</span>
      <button type="button" @click="loadAudio">
        重试
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.cover-player {
  display: grid;
  gap: 10px;
}

.cover-player__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.preview-btn {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 15px;
  border: 1px solid color-mix(in srgb, var(--music-accent, #2563eb) 35%, var(--music-line, #e5e7eb));
  border-radius: 12px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--music-accent, #2563eb);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.65;

    .iconify {
      animation: preview-spin 0.9s linear infinite;
    }
  }

  &:focus-visible {
    outline: 3px solid color-mix(in srgb, var(--music-accent, #2563eb) 25%, transparent);
    outline-offset: 2px;
  }
}

.cover-player__hint {
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;
}

.cover-player__audio {
  width: 100%;
  height: 40px;
}

@keyframes preview-spin {
  to {
    transform: rotate(360deg);
  }
}

.cover-player__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--music-danger, #dc2626);
  font-size: 12px;

  button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
}
</style>
