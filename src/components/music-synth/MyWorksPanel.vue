<script setup lang="ts">
import type { SynthesisHistoryEntry } from './useSynthesisHistory'
import type { CoverDetail, PublishedMusicResult } from '@/api/music/synthesis'
import type { MusicSummary } from '@/api/music/uploadMusic'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getCover } from '@/api/music/synthesis'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { formatDuration } from '@/store/musicStore'
import CoverResultCard from './CoverResultCard.vue'
import { isCoverPending, isCoverReady } from './coverState'
import SynthesisServiceNotice from './SynthesisServiceNotice.vue'
import { useSynthesisHistory } from './useSynthesisHistory'

const props = defineProps<{
  enabled: boolean
  active: boolean
  canConfigure: boolean
}>()

const emit = defineEmits<{
  create: []
  published: [music: PublishedMusicResult]
  play: [music: MusicSummary]
}>()

interface WorkItem {
  entry: SynthesisHistoryEntry
  cover?: CoverDetail
  error?: string
}

const { history, forgetCover } = useSynthesisHistory()
const items = ref<WorkItem[]>([])
const loading = ref(false)
const error = ref('')
let pollTimer: number | null = null
let disposed = false

const pendingCount = computed(() => items.value.filter(item => item.cover && isCoverPending(item.cover)).length)
const readyCount = computed(() => items.value.filter(item => item.cover && isCoverReady(item.cover)).length)

function clearPollTimer() {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer)
    pollTimer = null
  }
}

function stopPolling() {
  clearPollTimer()
}

function schedulePoll() {
  clearPollTimer()
  pollTimer = window.setTimeout(() => void pollPending(), 2000)
}

async function fetchEntry(entry: SynthesisHistoryEntry): Promise<WorkItem> {
  try {
    return { entry, cover: await getCover(entry.id) }
  }
  catch (cause) {
    return {
      entry,
      error: cause instanceof Error ? cause.message : '作品状态读取失败',
    }
  }
}

async function loadWorks() {
  if (!props.enabled || disposed)
    return
  if (items.value.length === 0)
    loading.value = true
  error.value = ''
  const snapshot = [...history.value]
  const results = await Promise.all(snapshot.map(fetchEntry))
  if (disposed)
    return
  items.value = results
  loading.value = false
  if (props.active && pendingCount.value > 0)
    schedulePoll()
  else
    stopPolling()
}

async function pollPending() {
  if (!props.enabled || !props.active || disposed)
    return
  const pending = items.value.filter(item => item.cover && isCoverPending(item.cover))
  if (pending.length === 0) {
    stopPolling()
    return
  }

  let failed = false
  await Promise.all(pending.map(async (item) => {
    const result = await fetchEntry(item.entry)
    if (disposed)
      return
    const index = items.value.findIndex(current => current.entry.id === item.entry.id)
    if (index < 0)
      return
    items.value[index] = result
    if (result.error)
      failed = true
  }))

  if (disposed)
    return
  if (failed) {
    stopPolling()
    return
  }
  if (pendingCount.value > 0)
    schedulePoll()
  else
    stopPolling()
}

async function retryItem(entry: SynthesisHistoryEntry) {
  const result = await fetchEntry(entry)
  if (disposed)
    return
  const index = items.value.findIndex(item => item.entry.id === entry.id)
  if (index >= 0)
    items.value[index] = result
}

function removeItem(entry: SynthesisHistoryEntry) {
  forgetCover(entry.id)
  items.value = items.value.filter(item => item.entry.id !== entry.id)
  if (pendingCount.value === 0)
    stopPolling()
}

function formatDate(value: string): string {
  if (!value)
    return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
    return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

watch(() => [props.enabled, props.active], () => {
  if (props.enabled && props.active)
    void loadWorks()
  else
    stopPolling()
})

onMounted(() => {
  if (props.enabled && props.active)
    void loadWorks()
})

onBeforeUnmount(() => {
  disposed = true
  stopPolling()
})
</script>

<template>
  <section class="works-panel">
    <div class="works-heading">
      <div>
        <span class="works-heading__eyebrow">MY WORKS</span>
        <h2>我的作品</h2>
        <p>在这里继续试听、查看进度，或把满意的作品发布到音乐库。</p>
      </div>
      <button type="button" class="works-refresh" :disabled="loading" @click="loadWorks">
        <Icon icon="tabler:refresh" width="16" height="16" />
        刷新状态
      </button>
    </div>

    <SynthesisServiceNotice
      v-if="!enabled"
      kind="feature-disabled"
      :can-configure="canConfigure"
    />

    <template v-else>
      <div class="works-note">
        <Icon icon="tabler:info-circle" width="15" height="15" />
        <span>作品记录保存在当前浏览器；服务端状态会在打开此页时自动同步。</span>
        <span v-if="items.length" class="works-count">{{ readyCount }} 首已完成 · {{ pendingCount }} 首进行中</span>
      </div>

      <div v-if="loading && items.length === 0" class="works-loading">
        <LoadingSpinner :size="20" />
        正在加载我的作品…
      </div>

      <div v-else-if="error" class="works-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" @click="loadWorks">
          重试
        </button>
      </div>

      <div v-else-if="items.length === 0" class="works-empty">
        <span class="works-empty__icon"><Icon icon="tabler:disc" width="34" height="34" /></span>
        <h3>还没有合成作品</h3>
        <p>去 AI 合成选择一首喜欢的歌，生成你的第一个翻唱作品。</p>
        <button type="button" @click="emit('create')">
          开始创作
          <Icon icon="tabler:arrow-right" width="16" height="16" />
        </button>
      </div>

      <div v-else class="works-grid">
        <article v-for="item in items" :key="item.entry.id" class="work-item">
          <button
            type="button"
            class="work-item__remove"
            title="从当前浏览器记录中移除"
            aria-label="从我的作品记录中移除"
            @click="removeItem(item.entry)"
          >
            <Icon icon="tabler:x" width="15" height="15" />
          </button>

          <div v-if="!item.cover" class="work-item__error">
            <span class="work-item__error-icon"><Icon icon="tabler:alert-circle" width="24" height="24" /></span>
            <h3>{{ item.entry.title }}</h3>
            <p>{{ item.error || '作品状态读取失败' }}</p>
            <button type="button" @click="retryItem(item.entry)">
              重试
            </button>
          </div>

          <template v-else>
            <div class="work-item__meta">
              <span v-if="formatDate(item.cover.created_at || item.entry.createdAt)">{{ formatDate(item.cover.created_at || item.entry.createdAt) }}</span>
              <span v-if="item.cover.duration">{{ formatDuration(item.cover.duration) }}</span>
            </div>
            <CoverResultCard
              :cover="item.cover"
              :published-music-id="item.entry.publishedMusicId || 0"
              @published="emit('published', $event)"
              @play="emit('play', $event)"
            />
            <p v-if="item.error" class="work-item__poll-error" role="alert">
              {{ item.error }}
              <button type="button" @click="retryItem(item.entry)">
                重试
              </button>
            </p>
          </template>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.works-panel {
  display: grid;
  gap: 18px;
}

.works-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 4px 2px 0;
}

.works-heading__eyebrow {
  color: var(--music-accent, #2563eb);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.works-heading h2 {
  margin: 7px 0 6px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: clamp(20px, 3vw, 26px);
  font-weight: 750;
  letter-spacing: -0.02em;
}

.works-heading p {
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 13px;
  line-height: 1.7;
}

.works-refresh {
  display: inline-flex;
  min-height: 38px;
  flex: none;
  align-items: center;
  gap: 7px;
  padding: 8px 12px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 11px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--music-accent, #2563eb);
    color: var(--music-accent, #2563eb);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.55;
  }
}

.works-note {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 13px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 12px;
  background: var(--music-soft, #f3f6fb);
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
  line-height: 1.5;

  .iconify {
    flex: none;
  }
}

.works-count {
  margin-left: auto;
  white-space: nowrap;
}

.works-loading,
.works-error,
.works-empty {
  display: flex;
  min-height: 280px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 10px;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 22px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 13px;
  text-align: center;
}

.works-error {
  color: var(--music-danger, #dc2626);

  button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--music-accent, #2563eb);
    font-weight: 700;
    cursor: pointer;
  }
}

.works-empty__icon {
  display: grid;
  width: 72px;
  height: 72px;
  place-items: center;
  border-radius: 22px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);
}

.works-empty h3 {
  margin: 6px 0 0;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 17px;
}

.works-empty p {
  max-width: 340px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
}

.works-empty button {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  gap: 7px;
  margin-top: 8px;
  padding: 9px 15px;
  border: 0;
  border-radius: 12px;
  background: var(--music-accent, #2563eb);
  color: var(--music-accent-ink, #fff);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.works-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
}

.work-item {
  position: relative;
  min-width: 0;
}

.work-item__remove {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 50%;
  background: var(--music-surface, var(--color-card-bg, #fff));
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  cursor: pointer;

  &:hover {
    border-color: var(--music-danger, #dc2626);
    color: var(--music-danger, #dc2626);
  }
}

.work-item__meta {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  min-height: 18px;
  padding: 0 38px 5px 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.work-item__error {
  display: flex;
  min-height: 220px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 24px;
  border: 1px solid color-mix(in srgb, var(--music-danger, #dc2626) 20%, var(--music-line, #e5e7eb));
  border-radius: 20px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  text-align: center;
}

.work-item__error-icon {
  color: var(--music-danger, #dc2626);
}

.work-item__error h3 {
  margin: 10px 0 5px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 14px;
}

.work-item__error p {
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;
  line-height: 1.6;
}

.work-item__error button,
.work-item__poll-error button {
  margin-top: 10px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--music-accent, #2563eb);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.work-item__poll-error {
  margin: 8px 4px 0;
  color: var(--music-danger, #dc2626);
  font-size: 11px;
  text-align: right;
}

@media (max-width: 800px) {
  .works-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .works-heading {
    flex-direction: column;
    gap: 12px;
  }

  .works-note {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .works-count {
    width: 100%;
    margin-left: 22px;
  }
}
</style>
