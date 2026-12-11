<script setup lang="ts">
import type { CoverDetail, PublishedMusicResult } from '@/api/music/synthesis'
import type { MusicSummary } from '@/api/music/uploadMusic'
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { publishCover } from '@/api/music/synthesis'
import defaultCover from '@/assets/music-default-cover.svg'
import { formatDuration } from '@/store/musicStore'
import CoverPlayer from './CoverPlayer.vue'
import { coverProgress, coverStatusLabel, isCoverFailed, isCoverPending, isCoverReady } from './coverState'
import { useSynthesisHistory } from './useSynthesisHistory'

const props = withDefaults(defineProps<{
  cover: CoverDetail
  canPublish?: boolean
  publishedMusicId?: number
}>(), {
  canPublish: true,
  publishedMusicId: 0,
})

const emit = defineEmits<{
  published: [music: PublishedMusicResult]
  play: [music: MusicSummary]
}>()

const publishEnabled = ref(false)
const publishTitle = ref('')
const publishTouched = ref(false)
const publishing = ref(false)
const publishError = ref('')
const publishedMusic = ref<PublishedMusicResult | null>(null)
const { markCoverPublished } = useSynthesisHistory()

const ready = computed(() => isCoverReady(props.cover))
const failed = computed(() => isCoverFailed(props.cover))
const pending = computed(() => isCoverPending(props.cover))
const progress = computed(() => coverProgress(props.cover))
const statusLabel = computed(() => coverStatusLabel(props.cover))
const title = computed(() => props.cover.title || '未命名作品')
const alreadyPublished = computed(() => !!publishedMusic.value || props.cover.published === true || Number(props.cover.music_id) > 0 || props.publishedMusicId > 0)

watch(() => props.cover.cover_id, () => {
  publishEnabled.value = false
  publishTitle.value = props.cover.title || ''
  publishTouched.value = false
  publishing.value = false
  publishError.value = ''
  publishedMusic.value = null
}, { immediate: true })

watch(() => props.cover.title, (value) => {
  if (!publishTouched.value)
    publishTitle.value = value || ''
})

async function submitPublish() {
  if (!ready.value || publishing.value || alreadyPublished.value)
    return
  publishing.value = true
  publishError.value = ''
  try {
    const music = await publishCover({
      cover_id: props.cover.cover_id,
      ...(publishTitle.value.trim() ? { title: publishTitle.value.trim() } : {}),
    })
    publishedMusic.value = music
    markCoverPublished(props.cover.cover_id, 'musicID' in music ? music.musicID : music.music_id)
    publishEnabled.value = false
    emit('published', music)
  }
  catch (cause) {
    publishError.value = cause instanceof Error ? cause.message : '发布失败，请稍后重试'
  }
  finally {
    publishing.value = false
  }
}
</script>

<template>
  <article class="cover-result" :class="{ 'cover-result--ready': ready, 'cover-result--failed': failed }">
    <header class="cover-result__header">
      <div class="cover-result__art">
        <img :src="defaultCover" alt="">
        <span class="cover-result__art-icon">
          <Icon :icon="ready ? 'tabler:disc' : failed ? 'tabler:alert-circle' : 'tabler:waveform'" width="24" height="24" />
        </span>
      </div>
      <div class="cover-result__heading">
        <span class="status-badge" :class="ready ? 'status-badge--success' : failed ? 'status-badge--danger' : 'status-badge--pending'">
          <span class="status-badge__dot" />
          {{ statusLabel }}
        </span>
        <h3>{{ title }}</h3>
        <p>
          <span v-if="cover.voice_name">{{ cover.voice_name }}</span>
          <span v-if="cover.duration && cover.duration > 0">{{ formatDuration(cover.duration) }}</span>
        </p>
      </div>
    </header>

    <div v-if="pending" class="cover-result__progress">
      <div class="progress-label">
        <span>{{ cover.message || '任务已提交，正在等待合成…' }}</span>
        <strong>{{ progress }}%</strong>
      </div>
      <div
        class="progress-track"
        role="progressbar"
        :aria-valuenow="progress"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span :style="{ width: `${progress}%` }" />
      </div>
      <p class="progress-note">
        合成一首歌可能需要几分钟，切换页面不会中断任务。
      </p>
    </div>

    <div v-else-if="failed" class="cover-result__message cover-result__message--error" role="alert">
      <Icon icon="tabler:alert-circle" width="18" height="18" />
      <span>{{ cover.message || '合成失败，请返回表单重新生成。' }}</span>
    </div>

    <template v-else>
      <CoverPlayer :cover-id="cover.cover_id" :title="title" />

      <div v-if="alreadyPublished" class="publish-success">
        <Icon icon="tabler:circle-check" width="19" height="19" />
        <span>已发布到平台音乐库</span>
        <button v-if="publishedMusic && 'musicID' in publishedMusic" type="button" @click="emit('play', publishedMusic)">
          立即收听
        </button>
      </div>

      <div v-else-if="canPublish" class="publish-panel">
        <label class="publish-switch">
          <input v-model="publishEnabled" type="checkbox">
          <span class="switch-track" aria-hidden="true"><span /></span>
          <span class="publish-switch__copy">
            <strong>发布到平台音乐库</strong>
            <small>发布后，其他用户也可以在音乐库中收听。</small>
          </span>
        </label>

        <div v-if="publishEnabled" class="publish-form">
          <label class="publish-title">
            <span>作品标题</span>
            <input
              v-model="publishTitle"
              type="text"
              maxlength="100"
              placeholder="留空则使用歌曲原名"
              @input="publishTouched = true"
            >
          </label>
          <button type="button" class="publish-btn" :disabled="publishing" @click="submitPublish">
            <Icon :icon="publishing ? 'tabler:loader' : 'tabler:upload'" width="17" height="17" />
            {{ publishing ? '发布中…' : '确认发布' }}
          </button>
        </div>
        <p v-if="publishError" class="publish-error" role="alert">
          {{ publishError }}
        </p>
      </div>
    </template>
  </article>
</template>

<style scoped lang="scss">
.cover-result {
  overflow: hidden;
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 20px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  box-shadow: var(--music-shadow, 0 12px 36px rgba(15, 23, 42, 0.05));

  &--ready {
    border-color: color-mix(in srgb, var(--music-success, #059669) 24%, var(--music-line, #e5e7eb));
  }

  &--failed {
    border-color: color-mix(in srgb, var(--music-danger, #dc2626) 25%, var(--music-line, #e5e7eb));
  }
}

.cover-result__header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
}

.cover-result__art {
  position: relative;
  width: 64px;
  height: 64px;
  flex: 0 0 64px;
  overflow: hidden;
  border-radius: 16px;
  background: var(--music-soft, #f3f6fb);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.72;
  }
}

.cover-result__art-icon {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--music-accent, #2563eb);
}

.cover-result__heading {
  min-width: 0;
  flex: 1;
}

.cover-result__heading h3 {
  margin: 7px 0 4px;
  overflow: hidden;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 16px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cover-result__heading p {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;

  span + span::before {
    margin-right: 8px;
    content: '·';
  }
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;

  &--success {
    background: color-mix(in srgb, var(--music-success, #059669) 12%, transparent);
    color: var(--music-success, #059669);
  }

  &--danger {
    background: color-mix(in srgb, var(--music-danger, #dc2626) 11%, transparent);
    color: var(--music-danger, #dc2626);
  }

  &--pending {
    background: var(--music-tint, #edf4ff);
    color: var(--music-accent, #2563eb);
  }
}

.status-badge__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}

.cover-result__progress,
.cover-result__message,
.cover-player,
.publish-panel,
.publish-success {
  margin: 0 18px 18px;
}

.progress-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 9px;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 12px;

  strong {
    flex: none;
    color: var(--music-accent, #2563eb);
    font-variant-numeric: tabular-nums;
  }
}

.progress-track {
  height: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--music-soft, #f3f6fb);

  span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--music-accent, #2563eb);
    transition: width 300ms ease;
  }
}

.progress-note {
  margin: 10px 0 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
  line-height: 1.6;
}

.cover-result__message {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.6;

  &--error {
    background: color-mix(in srgb, var(--music-danger, #dc2626) 9%, transparent);
    color: var(--music-danger, #dc2626);
  }

  .iconify {
    flex: none;
    margin-top: 1px;
  }
}

.publish-panel {
  padding-top: 16px;
  border-top: 1px solid var(--music-line, var(--color-border, #e5e7eb));
}

.publish-switch {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  cursor: pointer;

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    opacity: 0;
  }

  input:focus-visible + .switch-track {
    outline: 3px solid color-mix(in srgb, var(--music-accent, #2563eb) 25%, transparent);
    outline-offset: 2px;
  }
}

.switch-track {
  position: relative;
  width: 38px;
  height: 22px;
  flex: 0 0 38px;
  margin-top: 1px;
  border-radius: 999px;
  background: var(--music-line, #e5e7eb);
  transition: background 160ms ease;

  span {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.2);
    transition: transform 160ms ease;
  }
}

.publish-switch input:checked + .switch-track {
  background: var(--music-accent, #2563eb);

  span {
    transform: translateX(16px);
  }
}

.publish-switch__copy {
  display: grid;
  gap: 3px;
}

.publish-switch__copy strong {
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 13px;
  font-weight: 650;
}

.publish-switch__copy small {
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 11px;
  line-height: 1.5;
}

.publish-form {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin-top: 14px;
}

.publish-title {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 6px;

  span {
    color: var(--music-muted, var(--color-text-muted, #6b7280));
    font-size: 11px;
  }

  input {
    width: 100%;
    height: 40px;
    padding: 0 11px;
    border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
    border-radius: 11px;
    outline: none;
    background: var(--music-bg, var(--color-bg, #f7f8fb));
    color: var(--music-ink, var(--color-text, #171a21));
    font-size: 13px;

    &:focus {
      border-color: var(--music-accent, #2563eb);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--music-accent, #2563eb) 12%, transparent);
    }
  }
}

.publish-btn {
  display: inline-flex;
  height: 40px;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  border: 0;
  border-radius: 11px;
  background: var(--music-accent, #2563eb);
  color: var(--music-accent-ink, #fff);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--music-accent-hover, #1d4ed8);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.65;
  }
}

.publish-error {
  margin: 10px 0 0;
  color: var(--music-danger, #dc2626);
  font-size: 12px;
  line-height: 1.5;
}

.publish-success {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--music-success, #059669) 10%, transparent);
  color: var(--music-success, #059669);
  font-size: 13px;
  font-weight: 600;

  button {
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font-size: 12px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
}

@media (max-width: 480px) {
  .publish-form {
    align-items: stretch;
    flex-direction: column;
  }

  .publish-btn {
    justify-content: center;
  }
}
</style>
