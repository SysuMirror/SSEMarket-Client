<script setup lang="ts">
import type { VoiceOptions } from '@/api/xiaoqiu/voice'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getPostVoiceOptions, synthesizePostSpeech } from '@/api/xiaoqiu/voice'
import { useFeatureFlagStore } from '@/store/featureFlagStore'

const props = withDefaults(defineProps<{
  postId: number
  compact?: boolean
}>(), {
  compact: false,
})

const features = useFeatureFlagStore()
const options = ref<VoiceOptions | null>(null)
const optionsLoading = ref(false)
const playing = ref(false)
const loading = ref(false)
const error = ref('')
const cacheHit = ref<boolean | null>(null)
const pickerOpen = ref(false)
const selectedVoiceId = ref(0)

let audio: HTMLAudioElement | null = null
let objectUrl = ''
let requestVersion = 0
let mounted = true

// 同一时间只朗读一篇帖子，避免用户连点后多个声音重叠。
let activeAudio: HTMLAudioElement | null = null
let stopActive: (() => void) | null = null

const available = computed(() => options.value?.enabled === true && options.value.configured)
const multipleVoices = computed(() => (options.value?.voices.length || 0) > 1)
const selectedVoice = computed(() => options.value?.voices.find(voice => voice.id === selectedVoiceId.value))
const buttonLabel = computed(() => {
  if (loading.value)
    return '正在合成语音…'
  if (playing.value)
    return '停止朗读'
  if (!available.value)
    return options.value?.configured ? '管理员尚未开放可用音色' : '管理员尚未配置语音服务'
  if (error.value)
    return '朗读失败，点击重试'
  return '朗读这篇帖子'
})

function readSavedVoice() {
  try {
    const saved = Number(localStorage.getItem('post-voice-id'))
    return Number.isInteger(saved) && saved > 0 ? saved : 0
  }
  catch {
    return 0
  }
}

function syncSelectedVoice() {
  const voices = options.value?.voices || []
  const saved = readSavedVoice()
  if (voices.some(voice => voice.id === saved))
    selectedVoiceId.value = saved
  else if (voices.some(voice => voice.id === options.value?.default_voice_id))
    selectedVoiceId.value = options.value!.default_voice_id
  else
    selectedVoiceId.value = voices[0]?.id || 0
}

async function loadOptions() {
  if (optionsLoading.value)
    return
  optionsLoading.value = true
  error.value = ''
  try {
    const result = await getPostVoiceOptions()
    if (!mounted)
      return
    options.value = result
    syncSelectedVoice()
    if (!available.value)
      error.value = result.configured ? '管理员尚未开放可用音色' : '管理员尚未配置语音服务'
  }
  catch (cause) {
    if (mounted)
      error.value = cause instanceof Error ? cause.message : '语音配置读取失败'
  }
  finally {
    optionsLoading.value = false
  }
}

function releaseAudio() {
  if (audio) {
    audio.onended = null
    audio.onerror = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = ''
  }
  if (activeAudio === audio)
    activeAudio = null
  if (stopActive === stopPlayback)
    stopActive = null
  audio = null
  playing.value = false
}

function stopPlayback() {
  requestVersion += 1
  releaseAudio()
  loading.value = false
}

function finishPlayback() {
  releaseAudio()
  loading.value = false
}

async function togglePlayback() {
  if (playing.value || loading.value) {
    stopPlayback()
    return
  }
  if (!features.isEnabled('xiaoqiu.voice.enabled'))
    return
  if (!available.value) {
    await loadOptions()
    return
  }

  stopActive?.()
  stopPlayback()
  const version = ++requestVersion
  loading.value = true
  error.value = ''
  cacheHit.value = null
  pickerOpen.value = false

  try {
    const voiceId = options.value?.voices.some(voice => voice.id === selectedVoiceId.value)
      ? selectedVoiceId.value
      : undefined
    const { response, cacheHit: hit } = await synthesizePostSpeech({
      post_id: props.postId,
      voice_id: voiceId || undefined,
    })
    if (!mounted || version !== requestVersion) {
      await response.body?.cancel()
      return
    }
    const blob = await response.blob()
    if (!mounted || version !== requestVersion)
      return
    if (!blob.size)
      throw new Error('语音内容为空，请稍后重试')

    cacheHit.value = hit
    objectUrl = URL.createObjectURL(new Blob([blob], { type: 'audio/wav' }))
    const player = new Audio(objectUrl)
    player.preload = 'auto'
    audio = player
    activeAudio = player
    stopActive = stopPlayback
    player.onended = finishPlayback
    player.onerror = () => {
      if (version === requestVersion) {
        error.value = '音频播放失败，请点击重试'
        finishPlayback()
      }
    }
    await player.play()
    if (mounted && version === requestVersion)
      playing.value = true
  }
  catch (cause) {
    if (mounted && version === requestVersion) {
      error.value = cause instanceof Error && cause.name === 'NotAllowedError'
        ? '浏览器暂时阻止了播放，请再点击一次'
        : cause instanceof Error ? cause.message : '语音播放失败，请稍后重试'
      finishPlayback()
    }
  }
  finally {
    if (mounted && version === requestVersion)
      loading.value = false
  }
}

function chooseVoice(event: Event) {
  const select = event.target as HTMLSelectElement
  const id = Number(select.value)
  if (!options.value?.voices.some(voice => voice.id === id))
    return
  stopPlayback()
  error.value = ''
  cacheHit.value = null
  selectedVoiceId.value = id
  try {
    localStorage.setItem('post-voice-id', String(id))
  }
  catch {
    // ignore storage errors
  }
}

function closePicker(event: MouseEvent) {
  const root = (event.currentTarget as HTMLElement).closest('.post-audio')
  if (root && !root.contains(event.target as Node))
    pickerOpen.value = false
}

watch(() => props.postId, () => {
  stopPlayback()
  error.value = ''
  cacheHit.value = null
})

onMounted(() => {
  if (features.isEnabled('xiaoqiu.voice.enabled'))
    void loadOptions()
  document.addEventListener('click', closePicker)
})

onBeforeUnmount(() => {
  mounted = false
  stopPlayback()
  document.removeEventListener('click', closePicker)
})
</script>

<template>
  <span
    v-if="features.isEnabled('xiaoqiu.voice.enabled')"
    class="post-audio"
    :class="{ 'post-audio--compact': compact }"
    @click.stop
  >
    <span class="post-audio__control">
      <button
        type="button"
        class="post-audio__button"
        :class="{
          'post-audio__button--active': playing,
          'post-audio__button--error': !!error,
        }"
        :aria-label="buttonLabel"
        :aria-pressed="playing"
        :title="buttonLabel"
        :aria-busy="loading"
        @click="togglePlayback"
      >
        <span v-if="loading" class="post-audio__spin" aria-hidden="true" />
        <svg v-else-if="playing" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
        <svg v-else-if="error" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="m16 9 5 6m0-6-5 6" /></svg>
        <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" /></svg>
        <span v-if="!compact" class="post-audio__label">
          {{ loading ? '准备中' : playing ? '停止朗读' : error && available ? '重试' : '听帖子' }}
        </span>
      </button>
      <button
        v-if="multipleVoices"
        type="button"
        class="post-audio__voice-toggle"
        :aria-label="`选择朗读声音，当前${selectedVoice?.name || '默认声音'}`"
        :aria-expanded="pickerOpen"
        title="选择朗读声音"
        @click="pickerOpen = !pickerOpen"
      >
        <Icon icon="tabler:chevron-down" width="13" height="13" />
      </button>

      <span v-if="pickerOpen" class="post-audio__picker">
        <label :for="`post-voice-${postId}`">朗读声音</label>
        <select
          :id="`post-voice-${postId}`"
          :value="selectedVoiceId"
          @change="chooseVoice"
        >
          <option v-for="voice in options?.voices || []" :key="voice.id" :value="voice.id">
            {{ voice.name }}{{ voice.description ? ` · ${voice.description}` : '' }}
          </option>
        </select>
      </span>
    </span>

    <span v-if="!compact" class="post-audio__meta" role="status" aria-live="polite">
      <span v-if="error" class="post-audio__error">{{ error }}</span>
      <span v-else-if="cacheHit === true" class="post-audio__cached">
        <Icon icon="tabler:bolt" width="12" height="12" />
        已使用缓存语音
      </span>
      <span v-else-if="playing && selectedVoice">{{ selectedVoice.name }} · 正在朗读</span>
      <span v-else-if="optionsLoading">正在读取可用声音…</span>
    </span>
  </span>
</template>

<style scoped lang="scss">
.post-audio {
  --audio-accent: var(--nova-accent, #1a7cf8);
  --audio-tint: var(--nova-accent-tint, #edf4ff);
  display: inline-flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--color-text-secondary, var(--nova-ink-soft, #424956));
  font-size: 12px;
}

.post-audio__control {
  position: relative;
  display: inline-flex;
  align-items: stretch;
  max-width: 100%;
}

.post-audio__button,
.post-audio__voice-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  border: 1px solid var(--color-border, var(--nova-line, #e3e8f0));
  color: var(--audio-accent);
  background: var(--color-card, var(--nova-surface, #fff));
  cursor: pointer;
  transition: 160ms ease;
}

.post-audio__button {
  gap: 7px;
  padding: 0 14px;
  font: inherit;
  font-weight: 650;
  border-radius: 999px;

  &:hover,
  &:focus-visible {
    border-color: var(--audio-accent);
    background: var(--audio-tint);
    outline: none;
  }

  &:focus-visible {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--audio-accent) 22%, transparent);
  }
}

.post-audio__button--active {
  color: #fff;
  background: var(--audio-accent);
  border-color: var(--audio-accent);
}

.post-audio__button--error {
  color: var(--nova-danger, #dc2846);
}

.post-audio__voice-toggle {
  width: 28px;
  margin-left: -1px;
  padding: 0;
  border-radius: 0 999px 999px 0;

  &:hover,
  &:focus-visible {
    background: var(--audio-tint);
    outline: none;
  }
}

.post-audio__picker {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 30;
  display: flex;
  width: min(260px, 82vw);
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  color: var(--color-text, var(--nova-ink, #171a21));
  background: var(--color-card, var(--nova-surface, #fff));
  border: 1px solid var(--color-border, var(--nova-line, #e3e8f0));
  border-radius: 12px;
  box-shadow: var(--nova-shadow, 0 12px 32px rgba(20, 30, 45, 0.14));

  label {
    font-size: 11px;
    font-weight: 700;
  }

  select {
    width: 100%;
    min-height: 36px;
    padding: 6px 8px;
    font: inherit;
    color: inherit;
    background: var(--nova-surface-2, #f1f4f9);
    border: 1px solid var(--color-border, var(--nova-line, #e3e8f0));
    border-radius: 8px;
  }
}

.post-audio__meta {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 16px;
  padding-left: 4px;
  color: var(--color-text-muted, var(--nova-muted, #7b8494));
}

.post-audio__cached {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--nova-success, #0e9f6e);
}

.post-audio__error {
  color: var(--nova-danger, #dc2846);
}

.post-audio--compact {
  .post-audio__button {
    width: 32px;
    min-height: 32px;
    padding: 0;
  }

  .post-audio__voice-toggle {
    width: 22px;
    min-height: 32px;
  }

  .post-audio__picker {
    top: auto;
    right: 0;
    bottom: calc(100% + 8px);
    left: auto;
  }
}

.post-audio__spin {
  display: block;
  width: 15px;
  height: 15px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: post-audio-spin 900ms linear infinite;
}

@keyframes post-audio-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .post-audio__spin {
    animation: none;
  }
}
</style>
