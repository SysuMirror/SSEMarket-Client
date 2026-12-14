<script setup lang="ts">
import type { CoverDetail, PublishedMusicResult, SynthesisMode, SynthesisSong, SynthesisVoiceOptions } from '@/api/music/synthesis'
import type { MusicSummary } from '@/api/music/uploadMusic'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createCover, getCover, getSynthesisSongs, getSynthesisVoiceOptions, SynthesisApiError } from '@/api/music/synthesis'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { formatDuration } from '@/store/musicStore'
import CoverResultCard from './CoverResultCard.vue'
import { isCoverFailed, isCoverPending, isCoverReady } from './coverState'
import SynthesisServiceNotice from './SynthesisServiceNotice.vue'
import { useSynthesisHistory } from './useSynthesisHistory'

const props = defineProps<{
  enabled: boolean
  canConfigure: boolean
}>()

const emit = defineEmits<{
  published: [music: PublishedMusicResult]
  play: [music: MusicSummary]
}>()

type ServiceState = 'loading' | 'error' | 'feature-disabled' | 'disabled' | 'unconfigured' | 'no-voices' | 'ready'

const options = ref<SynthesisVoiceOptions | null>(null)
const songs = ref<SynthesisSong[]>([])
const optionsLoading = ref(false)
const songsLoading = ref(false)
const optionsError = ref('')
const songsError = ref('')
const selectedVoiceId = ref<number | null>(null)
const selectedSongId = ref<number | null>(null)
const songQuery = ref('')
const advancedOpen = ref(false)
const synthesisMode = ref<SynthesisMode>('whole')
const pitch = ref(0)
const submitting = ref(false)
const submitError = ref('')
const cover = ref<CoverDetail | null>(null)
const polling = ref(false)
const pollError = ref('')

const { rememberCover } = useSynthesisHistory()
let pollTimer: number | null = null
let pollFailures = 0
let disposed = false

const serviceState = computed<ServiceState>(() => {
  if (!props.enabled)
    return 'feature-disabled'
  if (!options.value && optionsLoading.value)
    return 'loading'
  if (!options.value && optionsError.value)
    return 'error'
  if (!options.value)
    return 'loading'
  if (!options.value.enabled)
    return 'disabled'
  if (!options.value.configured)
    return 'unconfigured'
  if (!Array.isArray(options.value.voices) || options.value.voices.length === 0)
    return 'no-voices'
  return 'ready'
})

const filteredSongs = computed(() => {
  const query = songQuery.value.trim().toLowerCase()
  if (!query)
    return songs.value
  return songs.value.filter(song => song.title.toLowerCase().includes(query))
})

const selectedSong = computed(() => songs.value.find(song => song.id === selectedSongId.value) || null)
const voices = computed(() => options.value?.voices ?? [])
const selectedVoice = computed(() => voices.value.find(voice => voice.id === selectedVoiceId.value) || null)
const canGenerate = computed(() => serviceState.value === 'ready' && !!selectedSong.value && !!selectedVoice.value && !submitting.value)

async function loadOptions() {
  if (!props.enabled)
    return
  optionsLoading.value = true
  optionsError.value = ''
  try {
    const next = await getSynthesisVoiceOptions()
    if (disposed)
      return
    options.value = next
    const voices = Array.isArray(next.voices) ? next.voices : []
    const currentAllowed = voices.some(voice => voice.id === selectedVoiceId.value)
    if (!currentAllowed) {
      const defaultAllowed = voices.some(voice => voice.id === next.default_voice_id)
      selectedVoiceId.value = defaultAllowed ? next.default_voice_id : voices[0]?.id ?? null
    }
  }
  catch (cause) {
    if (!disposed)
      optionsError.value = cause instanceof Error ? cause.message : '语音配置读取失败'
  }
  finally {
    if (!disposed)
      optionsLoading.value = false
  }
}

async function loadSongs() {
  if (!props.enabled)
    return
  songsLoading.value = true
  songsError.value = ''
  try {
    const next = await getSynthesisSongs()
    if (disposed)
      return
    songs.value = next
    if (!songs.value.some(song => song.id === selectedSongId.value))
      selectedSongId.value = songs.value[0]?.id ?? null
  }
  catch (cause) {
    if (!disposed)
      songsError.value = cause instanceof Error ? cause.message : '歌曲列表读取失败'
  }
  finally {
    if (!disposed)
      songsLoading.value = false
  }
}

async function loadAll() {
  await Promise.allSettled([loadOptions(), loadSongs()])
}

function chooseSong(song: SynthesisSong) {
  selectedSongId.value = song.id
}

function chooseVoice(id: number) {
  selectedVoiceId.value = id
}

function resetAdvanced() {
  synthesisMode.value = 'whole'
  pitch.value = 0
}

function clearPollTimer() {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer)
    pollTimer = null
  }
}

function stopPolling() {
  clearPollTimer()
  polling.value = false
}

function schedulePoll(delay = 2000) {
  clearPollTimer()
  pollTimer = window.setTimeout(() => void pollCover(), delay)
}

function startPolling() {
  if (polling.value || !cover.value || !isCoverPending(cover.value))
    return
  polling.value = true
  pollFailures = 0
  schedulePoll()
}

async function pollCover() {
  const coverId = cover.value?.cover_id
  if (!coverId || disposed)
    return
  try {
    const next = await getCover(coverId)
    if (disposed || cover.value?.cover_id !== coverId)
      return
    cover.value = next
    pollFailures = 0
    pollError.value = ''
    if (isCoverReady(next) || isCoverFailed(next))
      stopPolling()
    else
      schedulePoll()
  }
  catch (cause) {
    if (disposed || cover.value?.cover_id !== coverId)
      return
    pollFailures += 1
    const retryable = !(cause instanceof SynthesisApiError) || cause.retryable
    if (retryable && pollFailures < 5) {
      pollError.value = '网络暂时不稳定，正在自动重试获取进度。'
      schedulePoll(Math.min(2000 * (2 ** (pollFailures - 1)), 10_000))
      return
    }
    pollError.value = cause instanceof Error ? cause.message : '获取合成进度失败'
    stopPolling()
  }
}

function retryPolling() {
  if (!cover.value || !isCoverPending(cover.value))
    return
  pollError.value = ''
  startPolling()
}

async function generate() {
  if (!canGenerate.value || !selectedSong.value || !selectedVoice.value)
    return
  stopPolling()
  submitError.value = ''
  pollError.value = ''
  cover.value = null
  submitting.value = true
  try {
    const created = await createCover({
      song_id: selectedSong.value.id,
      voice_id: selectedVoice.value.id,
      synthesis: synthesisMode.value,
      ...(pitch.value !== 0 ? { params: { pitch: pitch.value } } : {}),
    })
    rememberCover(created)
    if (disposed)
      return
    cover.value = created
    if (isCoverPending(created))
      startPolling()
  }
  catch (cause) {
    if (!disposed)
      submitError.value = cause instanceof Error ? cause.message : '合成提交失败，请稍后重试'
  }
  finally {
    if (!disposed)
      submitting.value = false
  }
}

function onPublished(music: PublishedMusicResult) {
  emit('published', music)
}

function onPlay(music: MusicSummary) {
  emit('play', music)
}

watch(() => props.enabled, (enabled) => {
  if (enabled)
    void loadAll()
  else
    stopPolling()
})

onMounted(() => {
  if (props.enabled)
    void loadAll()
})

onBeforeUnmount(() => {
  disposed = true
  stopPolling()
})
</script>

<template>
  <section class="synth-panel">
    <div class="panel-heading">
      <div>
        <span class="panel-heading__eyebrow">AI MUSIC</span>
        <h2>让熟悉的旋律，换成你的声音</h2>
        <p>选择平台歌曲与开放音色，生成后先试听，再决定是否发布。</p>
      </div>
      <span class="panel-heading__badge">
        <Icon icon="tabler:sparkles" width="15" height="15" />
        Voice Studio
      </span>
    </div>

    <div v-if="serviceState === 'loading'" class="synth-loading">
      <LoadingSpinner :size="22" />
      正在读取语音服务与歌曲…
    </div>

    <SynthesisServiceNotice
      v-else-if="serviceState !== 'ready'"
      :kind="serviceState"
      :message="optionsError"
      :can-configure="canConfigure"
      @retry="loadAll"
    />

    <template v-else>
      <div class="synth-layout">
        <form class="synth-form" @submit.prevent="generate">
          <section class="form-section">
            <div class="form-section__heading">
              <span class="step-number">1</span>
              <div>
                <h3>选择歌曲</h3>
                <p>从平台歌曲库中选择一首歌。</p>
              </div>
            </div>

            <div class="song-search">
              <Icon icon="tabler:search" width="17" height="17" />
              <input v-model="songQuery" type="search" placeholder="搜索歌曲名称" aria-label="搜索平台歌曲">
              <span>{{ songs.length }} 首</span>
            </div>

            <div v-if="songsLoading" class="picker-state">
              <LoadingSpinner :size="17" />
              正在加载歌曲…
            </div>
            <div v-else-if="songsError" class="picker-state picker-state--error" role="alert">
              <span>{{ songsError }}</span>
              <button type="button" @click="loadSongs">
                重试
              </button>
            </div>
            <div v-else-if="filteredSongs.length === 0" class="picker-state">
              {{ songQuery ? '没有找到相关歌曲' : '平台歌曲库暂无可翻唱歌曲' }}
            </div>
            <div v-else class="song-options" role="listbox" aria-label="平台歌曲">
              <button
                v-for="song in filteredSongs"
                :key="song.id"
                type="button"
                class="song-option"
                :class="{ 'song-option--selected': selectedSongId === song.id }"
                role="option"
                :aria-selected="selectedSongId === song.id"
                @click="chooseSong(song)"
              >
                <span class="song-option__icon">
                  <Icon icon="tabler:music" width="18" height="18" />
                </span>
                <span class="song-option__copy">
                  <strong>{{ song.title }}</strong>
                  <small>
                    {{ formatDuration(song.duration) }}
                    <span :class="song.separated ? 'is-fast' : ''">{{ song.separated ? '已分离 · 生成更快' : '需先分离人声' }}</span>
                  </small>
                </span>
                <span class="song-option__check">
                  <Icon v-if="selectedSongId === song.id" icon="tabler:check" width="15" height="15" />
                </span>
              </button>
            </div>
          </section>

          <section class="form-section">
            <div class="form-section__heading">
              <span class="step-number">2</span>
              <div>
                <h3>选择音色</h3>
                <p>仅展示管理员开放给用户使用的音色。</p>
              </div>
            </div>

            <div class="voice-options" role="radiogroup" aria-label="开放音色">
              <button
                v-for="voice in voices"
                :key="voice.id"
                type="button"
                class="voice-option"
                :class="{ 'voice-option--selected': selectedVoiceId === voice.id }"
                role="radio"
                :aria-checked="selectedVoiceId === voice.id"
                @click="chooseVoice(voice.id)"
              >
                <span class="voice-option__avatar">
                  <Icon icon="tabler:waveform" width="20" height="20" />
                </span>
                <span class="voice-option__copy">
                  <strong>{{ voice.name || `音色 #${voice.id}` }}</strong>
                  <small>{{ voice.description || 'Voice Studio 音色' }}</small>
                </span>
                <span class="voice-option__radio" aria-hidden="true" />
              </button>
            </div>
          </section>

          <section class="advanced-section">
            <button
              type="button"
              class="advanced-toggle"
              :aria-expanded="advancedOpen"
              @click="advancedOpen = !advancedOpen"
            >
              <span>
                <Icon icon="tabler:adjustments-horizontal" width="17" height="17" />
                高级参数
              </span>
              <Icon :icon="advancedOpen ? 'tabler:chevron-up' : 'tabler:chevron-down'" width="17" height="17" />
            </button>

            <div v-if="advancedOpen" class="advanced-body">
              <fieldset class="mode-fieldset">
                <legend>合成方式</legend>
                <label class="mode-option" :class="{ 'mode-option--selected': synthesisMode === 'whole' }">
                  <input v-model="synthesisMode" type="radio" value="whole">
                  <span>
                    <strong>整首合成</strong>
                    <small>同一音色演绎整首歌，推荐默认。</small>
                  </span>
                </label>
                <label class="mode-option" :class="{ 'mode-option--selected': synthesisMode === 'segments' }">
                  <input v-model="synthesisMode" type="radio" value="segments">
                  <span>
                    <strong>分段合成</strong>
                    <small>按段落或声部处理，耗时可能更长。</small>
                  </span>
                </label>
              </fieldset>

              <label class="pitch-field">
                <span class="pitch-field__label">
                  <strong>音高偏移</strong>
                  <output>{{ pitch > 0 ? '+' : '' }}{{ pitch }} 半音</output>
                </span>
                <input v-model.number="pitch" type="range" min="-12" max="12" step="1">
                <span class="pitch-field__scale"><span>低音</span><span>原调</span><span>高音</span></span>
              </label>

              <button type="button" class="reset-advanced" @click="resetAdvanced">
                恢复默认参数
              </button>
            </div>
          </section>

          <div v-if="optionsError" class="inline-error" role="alert">
            <span>{{ optionsError }}</span>
            <button type="button" @click="loadOptions">
              重新读取配置
            </button>
          </div>
          <div v-if="submitError" class="inline-error" role="alert">
            <Icon icon="tabler:alert-circle" width="17" height="17" />
            <span>{{ submitError }}</span>
          </div>

          <div class="generate-area">
            <div class="generate-summary">
              <span v-if="selectedSong">{{ selectedSong.title }}</span>
              <span v-else>尚未选择歌曲</span>
              <Icon icon="tabler:arrow-right" width="14" height="14" />
              <span v-if="selectedVoice">{{ selectedVoice.name || `音色 #${selectedVoice.id}` }}</span>
              <span v-else>尚未选择音色</span>
            </div>
            <button type="submit" class="generate-btn" :disabled="!canGenerate">
              <Icon :icon="submitting ? 'tabler:loader' : 'tabler:sparkles'" width="19" height="19" />
              {{ submitting ? '正在提交…' : '开始合成' }}
            </button>
            <p class="generate-hint">
              合成可能消耗平台额度，请耐心等待任务完成。
            </p>
          </div>
        </form>

        <aside class="result-column">
          <div v-if="submitting" class="result-placeholder result-placeholder--busy">
            <span class="result-placeholder__icon">
              <Icon icon="tabler:disc" width="32" height="32" />
            </span>
            <h3>正在提交合成任务</h3>
            <p>马上就好，请勿重复点击。</p>
          </div>

          <template v-else-if="cover">
            <CoverResultCard
              :key="cover.cover_id"
              :cover="cover"
              @published="onPublished"
              @play="onPlay"
            />
            <div v-if="pollError" class="poll-error" role="alert">
              <span>{{ pollError }}</span>
              <button v-if="isCoverPending(cover)" type="button" @click="retryPolling">
                重试获取进度
              </button>
            </div>
            <button v-if="isCoverFailed(cover) && canGenerate" type="button" class="retry-generate" @click="generate">
              <Icon icon="tabler:refresh" width="16" height="16" />
              使用当前设置重新合成
            </button>
          </template>

          <div v-else class="result-placeholder">
            <span class="result-placeholder__icon">
              <Icon icon="tabler:disc" width="34" height="34" />
            </span>
            <h3>你的作品会出现在这里</h3>
            <p>选好歌曲和音色后点击“开始合成”。完成后可以试听，再选择是否发布到音乐库。</p>
            <div class="result-placeholder__steps">
              <span><Icon icon="tabler:check" width="14" height="14" />选择歌曲与音色</span>
              <span><Icon icon="tabler:check" width="14" height="14" />等待 AI 合成</span>
              <span><Icon icon="tabler:check" width="14" height="14" />试听并选择是否发布</span>
            </div>
          </div>
        </aside>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.synth-panel {
  display: grid;
  gap: 20px;
}

.panel-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 4px 2px 0;
}

.panel-heading__eyebrow {
  color: var(--music-accent, #2563eb);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.panel-heading h2 {
  margin: 7px 0 6px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: clamp(20px, 3vw, 26px);
  font-weight: 750;
  letter-spacing: -0.02em;
}

.panel-heading p {
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 13px;
  line-height: 1.7;
}

.panel-heading__badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb, var(--music-accent, #2563eb) 18%, var(--music-line, #e5e7eb));
  border-radius: 999px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);
  font-size: 11px;
  font-weight: 650;
}

.synth-loading {
  display: flex;
  min-height: 280px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 22px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 13px;
}

.synth-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 0.8fr);
  align-items: start;
  gap: 20px;
}

.synth-form,
.result-column {
  min-width: 0;
}

.synth-form {
  overflow: hidden;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 22px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  box-shadow: var(--music-shadow, 0 12px 36px rgba(15, 23, 42, 0.05));
}

.form-section {
  padding: 22px;
  border-bottom: 1px solid var(--music-line, var(--color-border, #e5e7eb));
}

.form-section__heading {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-bottom: 16px;
}

.step-number {
  display: grid;
  width: 26px;
  height: 26px;
  flex: 0 0 26px;
  place-items: center;
  border-radius: 9px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);
  font-size: 12px;
  font-weight: 750;
}

.form-section__heading h3 {
  margin: 2px 0 3px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 15px;
  font-weight: 700;
}

.form-section__heading p {
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;
  line-height: 1.6;
}

.song-search {
  display: flex;
  height: 42px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 12px;
  background: var(--music-bg, var(--color-bg, #f7f8fb));
  color: var(--music-muted, var(--color-text-muted, #6b7280));

  &:focus-within {
    border-color: var(--music-accent, #2563eb);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--music-accent, #2563eb) 11%, transparent);
  }

  input {
    min-width: 0;
    flex: 1;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--music-ink, var(--color-text, #171a21));
    font-size: 13px;

    &::placeholder {
      color: var(--music-muted, var(--color-text-muted, #6b7280));
    }
  }

  > span {
    flex: none;
    font-size: 11px;
  }
}

.song-options {
  display: grid;
  max-height: 264px;
  gap: 7px;
  margin-top: 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.song-option {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 13px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background 150ms ease;

  &:hover {
    border-color: color-mix(in srgb, var(--music-accent, #2563eb) 40%, var(--music-line, #e5e7eb));
  }

  &--selected {
    border-color: var(--music-accent, #2563eb);
    background: var(--music-tint, #edf4ff);
  }
}

.song-option__icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border-radius: 10px;
  background: var(--music-soft, #f3f6fb);
  color: var(--music-accent, #2563eb);
}

.song-option__copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 4px;
}

.song-option__copy strong {
  overflow: hidden;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 13px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.song-option__copy small {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
  font-variant-numeric: tabular-nums;

  .is-fast {
    color: var(--music-success, #059669);
  }
}

.song-option__check {
  display: grid;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  place-items: center;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 50%;
  color: #fff;

  .song-option--selected & {
    border-color: var(--music-accent, #2563eb);
    background: var(--music-accent, #2563eb);
  }
}

.picker-state {
  display: flex;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 10px;
  border: 1px dashed var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 13px;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;

  &--error {
    flex-direction: column;
    color: var(--music-danger, #dc2626);
  }

  button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--music-accent, #2563eb);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
}

.voice-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.voice-option {
  position: relative;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 14px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background 150ms ease;

  &:hover {
    border-color: color-mix(in srgb, var(--music-accent, #2563eb) 40%, var(--music-line, #e5e7eb));
  }

  &--selected {
    border-color: var(--music-accent, #2563eb);
    background: var(--music-tint, #edf4ff);
  }
}

.voice-option__avatar {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  place-items: center;
  border-radius: 12px;
  background: var(--music-soft, #f3f6fb);
  color: var(--music-accent, #2563eb);
}

.voice-option__copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 4px;
}

.voice-option__copy strong,
.voice-option__copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.voice-option__copy strong {
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 13px;
  font-weight: 650;
}

.voice-option__copy small {
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
}

.voice-option__radio {
  width: 15px;
  height: 15px;
  flex: 0 0 15px;
  border: 1.5px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 50%;

  .voice-option--selected & {
    border: 4px solid var(--music-accent, #2563eb);
  }
}

.advanced-section {
  border-bottom: 1px solid var(--music-line, var(--color-border, #e5e7eb));
}

.advanced-toggle {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  padding: 16px 22px;
  border: 0;
  background: transparent;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;

  > span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .iconify {
    color: var(--music-muted, var(--color-text-muted, #6b7280));
  }
}

.advanced-body {
  display: grid;
  gap: 18px;
  padding: 0 22px 22px;
}

.mode-fieldset {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
  margin: 0;
  padding: 0;
  border: 0;

  legend {
    margin-bottom: 9px;
    color: var(--music-muted, var(--color-text-muted, #6b7280));
    font-size: 11px;
  }
}

.mode-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 11px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 12px;
  cursor: pointer;

  &--selected {
    border-color: var(--music-accent, #2563eb);
    background: var(--music-tint, #edf4ff);
  }

  input {
    margin: 3px 0 0;
    accent-color: var(--music-accent, #2563eb);
  }

  span {
    display: grid;
    gap: 3px;
  }

  strong {
    color: var(--music-ink, var(--color-text, #171a21));
    font-size: 12px;
  }

  small {
    color: var(--music-muted, var(--color-text-muted, #6b7280));
    font-size: 10px;
    line-height: 1.5;
  }
}

.pitch-field {
  display: grid;
  gap: 9px;
}

.pitch-field__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;

  strong {
    color: var(--music-ink, var(--color-text, #171a21));
    font-size: 12px;
  }

  output {
    color: var(--music-accent, #2563eb);
    font-size: 11px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
}

.pitch-field input {
  width: 100%;
  accent-color: var(--music-accent, #2563eb);
  cursor: pointer;
}

.pitch-field__scale {
  display: flex;
  justify-content: space-between;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 10px;
}

.reset-advanced {
  justify-self: start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--music-accent, #2563eb);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}

.inline-error {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 22px 0;
  padding: 10px 12px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--music-danger, #dc2626) 9%, transparent);
  color: var(--music-danger, #dc2626);
  font-size: 12px;
  line-height: 1.5;

  button {
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
  }
}

.generate-area {
  padding: 20px 22px 22px;
}

.generate-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-bottom: 12px;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;

  span {
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.generate-btn {
  display: inline-flex;
  width: 100%;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 0;
  border-radius: 13px;
  background: var(--music-accent, #2563eb);
  color: var(--music-accent-ink, #fff);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 20px color-mix(in srgb, var(--music-accent, #2563eb) 22%, transparent);

  &:hover:not(:disabled) {
    background: var(--music-accent-hover, #1d4ed8);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
    box-shadow: none;
  }
}

.generate-hint {
  margin: 9px 0 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 10px;
  line-height: 1.5;
  text-align: center;
}

.result-column {
  display: grid;
  gap: 12px;
}

.result-placeholder {
  display: flex;
  min-height: 360px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 32px 24px;
  border: 1px dashed var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 22px;
  background: color-mix(in srgb, var(--music-surface, var(--color-card-bg, #fff)) 72%, transparent);
  text-align: center;

  &--busy {
    border-style: solid;
  }
}

.result-placeholder__icon {
  display: grid;
  width: 72px;
  height: 72px;
  place-items: center;
  margin-bottom: 18px;
  border-radius: 22px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);

  .result-placeholder--busy & {
    animation: soft-pulse 1.6s ease-in-out infinite;
  }
}

.result-placeholder h3 {
  margin: 0 0 8px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 16px;
  font-weight: 700;
}

.result-placeholder p {
  max-width: 300px;
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;
  line-height: 1.75;
}

.result-placeholder__steps {
  display: grid;
  gap: 8px;
  margin-top: 22px;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
  text-align: left;

  span {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .iconify {
    color: var(--music-success, #059669);
  }
}

.poll-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--music-warning, #d97706) 10%, transparent);
  color: var(--music-warning, #d97706);
  font-size: 12px;

  button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }
}

.retry-generate {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 12px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

@keyframes soft-pulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.04);
    opacity: 0.78;
  }
}

@media (max-width: 900px) {
  .synth-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .result-placeholder {
    min-height: 240px;
  }
}

@media (max-width: 600px) {
  .panel-heading {
    flex-direction: column;
    gap: 10px;
  }

  .form-section,
  .generate-area {
    padding: 18px;
  }

  .advanced-toggle {
    padding: 15px 18px;
  }

  .advanced-body {
    padding: 0 18px 18px;
  }

  .voice-options,
  .mode-fieldset {
    grid-template-columns: minmax(0, 1fr);
  }

  .inline-error {
    margin-right: 18px;
    margin-left: 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .result-placeholder__icon {
    animation: none !important;
  }
}
</style>
