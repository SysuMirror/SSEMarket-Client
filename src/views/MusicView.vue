<script setup lang="ts">
import type { PublishedMusicResult } from '@/api/music/synthesis'
import type { MusicSummary } from '@/api/music/uploadMusic'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { deleteMusic } from '@/api/music/controlMusic'
import { getMusicList } from '@/api/music/getMusicList'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import MyWorksPanel from '@/components/music-synth/MyWorksPanel.vue'
import SynthesisPanel from '@/components/music-synth/SynthesisPanel.vue'
import UploadDialog from '@/components/music/UploadDialog.vue'
import PresenceBadge from '@/components/PresenceBadge.vue'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { formatDuration, musicCoverOrDefault, useMusicStore } from '@/store/musicStore'
import { useUserStore } from '@/store/userStore'
import { isBootstrapAdminEmail } from '@/utils/adminAccess'

type MusicTab = 'library' | 'synth' | 'works'

const PAGE_SIZE = 20
const features = useFeatureFlagStore()
const { isLogin, userInfo } = useUserStore()
const { current, isPlaying, playMusic, playAll, togglePlay } = useMusicStore()

const activeTab = ref<MusicTab>('library')
const featureReady = ref(false)
const isLoading = ref(true)
const loadError = ref('')
const songs = ref<MusicSummary[]>([])
const searchInput = ref('')
const searchKeyword = ref('')
const page = ref(0)
const hasMore = ref(false)
const uploadVisible = ref(false)
let fetchSeq = 0

const synthesisEnabled = computed(() => features.isEnabled('xiaoqiu.voice.enabled'))
const canConfigure = computed(() => isLogin.value && isBootstrapAdminEmail(userInfo.email))
const isCurrent = (music: MusicSummary) => current.value?.musicID === music.musicID
const emptyHint = computed(() => searchKeyword.value ? '没有找到相关音乐' : '音乐库还是空的，来上传第一首吧')

async function fetchSongs() {
  const seq = ++fetchSeq
  isLoading.value = true
  loadError.value = ''
  try {
    const list = await getMusicList({
      search: searchKeyword.value,
      limit: PAGE_SIZE,
      offset: page.value * PAGE_SIZE,
    })
    if (seq !== fetchSeq)
      return
    songs.value = list
    hasMore.value = list.length === PAGE_SIZE
  }
  catch (cause) {
    if (seq === fetchSeq)
      loadError.value = cause instanceof Error ? cause.message : '音乐库加载失败'
  }
  finally {
    if (seq === fetchSeq)
      isLoading.value = false
  }
}

function search() {
  searchKeyword.value = searchInput.value.trim()
  page.value = 0
  void fetchSongs()
}

function clearSearch() {
  searchInput.value = ''
  if (!searchKeyword.value)
    return
  searchKeyword.value = ''
  page.value = 0
  void fetchSongs()
}

function prevPage() {
  if (page.value <= 0)
    return
  page.value -= 1
  void fetchSongs()
}

function nextPage() {
  if (!hasMore.value)
    return
  page.value += 1
  void fetchSongs()
}

function playSong(music: MusicSummary) {
  if (isCurrent(music))
    togglePlay()
  else
    playMusic(music)
}

function onSongKeydown(event: KeyboardEvent, music: MusicSummary) {
  if (event.target !== event.currentTarget)
    return
  playSong(music)
}

function playEverything() {
  if (songs.value.length > 0)
    playAll(songs.value, 0)
}

async function removeSong(music: MusicSummary) {
  if (!await confirmDialog({ message: `确定删除「${music.title}」吗？`, confirmText: '删除', danger: true }))
    return
  try {
    await deleteMusic(music.musicID)
    showMsg('删除成功')
    await fetchSongs()
  }
  catch (cause) {
    showMsg(cause instanceof Error ? cause.message : '删除失败')
  }
}

function onUploadPublished(music: MusicSummary) {
  page.value = 0
  searchKeyword.value = ''
  searchInput.value = ''
  void fetchSongs()
  playMusic(music)
}

async function onSynthesisPublished(result: PublishedMusicResult) {
  showMsg('作品已发布到平台音乐库', 'success')
  page.value = 0
  searchKeyword.value = ''
  searchInput.value = ''
  void fetchSongs()
  if ('musicID' in result) {
    playMusic(result)
    return
  }
  try {
    const list = await getMusicList({ ids: [result.music_id] })
    if (list[0])
      playMusic(list[0])
  }
  catch {
    // 发布已成功；单曲元数据读取失败时不影响音乐库刷新。
  }
}

function playPublished(music: MusicSummary) {
  playMusic(music)
}

function goCreate() {
  activeTab.value = 'synth'
}

onMounted(() => {
  void fetchSongs()
  void features.refresh().finally(() => {
    featureReady.value = true
  })
})
</script>

<template>
  <div class="music-page">
    <header class="music-hero">
      <div class="music-hero__copy">
        <span class="music-hero__eyebrow">SSE MARKET · MUSIC</span>
        <h1>音乐</h1>
        <p>发现社区里的好音乐，也让熟悉的旋律换成你的声音。</p>
        <div class="music-hero__presence">
          <PresenceBadge
            scene="music"
            :target-id="isPlaying && current ? current.musicID : 0"
            label="正在听这首歌"
          />
        </div>
      </div>
      <div class="music-hero__disc" aria-hidden="true">
        <span class="music-hero__disc-ring" />
        <Icon icon="tabler:disc" width="54" height="54" />
      </div>
    </header>

    <nav class="music-tabs" role="tablist" aria-label="音乐功能">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'library'"
        :class="{ 'music-tabs__item--active': activeTab === 'library' }"
        @click="activeTab = 'library'"
      >
        <Icon icon="tabler:library" width="18" height="18" />
        音乐库
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'synth'"
        :class="{ 'music-tabs__item--active': activeTab === 'synth' }"
        @click="activeTab = 'synth'"
      >
        <Icon icon="tabler:sparkles" width="18" height="18" />
        AI 合成
        <Icon v-if="featureReady && !synthesisEnabled" icon="tabler:lock" class="music-tabs__lock" width="13" height="13" />
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'works'"
        :class="{ 'music-tabs__item--active': activeTab === 'works' }"
        @click="activeTab = 'works'"
      >
        <Icon icon="tabler:disc" width="18" height="18" />
        我的作品
        <Icon v-if="featureReady && !synthesisEnabled" icon="tabler:lock" class="music-tabs__lock" width="13" height="13" />
      </button>
    </nav>

    <main class="music-content">
      <section v-show="activeTab === 'library'" class="library-panel" aria-label="平台音乐库">
        <div class="library-toolbar">
          <div class="library-toolbar__title">
            <h2>平台音乐库</h2>
            <p>大家上传与发布的音乐，都在这里。</p>
          </div>
          <div class="library-actions">
            <form class="library-search" @submit.prevent="search">
              <Icon icon="tabler:search" width="17" height="17" />
              <input v-model="searchInput" type="search" placeholder="搜索歌曲 / 歌手 / 专辑" aria-label="搜索音乐库">
              <button v-if="searchInput" type="button" aria-label="清空搜索" @click="clearSearch">
                <Icon icon="tabler:x" width="15" height="15" />
              </button>
              <button type="submit" class="library-search__submit" aria-label="搜索">
                <Icon icon="tabler:arrow-right" width="16" height="16" />
              </button>
            </form>
            <button type="button" class="library-btn library-btn--secondary" :disabled="songs.length === 0" @click="playEverything">
              <Icon icon="tabler:player-play-filled" width="16" height="16" />
              播放全部
            </button>
            <button type="button" class="library-btn library-btn--primary" @click="uploadVisible = true">
              <Icon icon="tabler:cloud-upload" width="17" height="17" />
              上传音乐
            </button>
          </div>
        </div>

        <div v-if="isLoading" class="song-list song-list--loading" aria-busy="true" aria-label="正在加载音乐">
          <div v-for="index in 5" :key="index" class="song-row skeleton-row">
            <span class="skeleton skeleton--index" />
            <span class="skeleton skeleton--cover" />
            <span class="skeleton skeleton--info" />
            <span class="skeleton skeleton--meta" />
          </div>
        </div>

        <div v-else-if="loadError" class="library-state library-state--error" role="alert">
          <span class="library-state__icon"><Icon icon="tabler:wifi-off" width="30" height="30" /></span>
          <h3>音乐库加载失败</h3>
          <p>{{ loadError }}</p>
          <button type="button" @click="fetchSongs">
            <Icon icon="tabler:refresh" width="16" height="16" />
            重试
          </button>
        </div>

        <div v-else-if="songs.length === 0" class="library-state">
          <span class="library-state__icon"><Icon icon="tabler:music" width="32" height="32" /></span>
          <h3>{{ searchKeyword ? '没有找到相关音乐' : '音乐库还是空的' }}</h3>
          <p>{{ emptyHint }}</p>
          <button v-if="searchKeyword" type="button" @click="clearSearch">
            清空搜索
          </button>
          <button v-else type="button" @click="uploadVisible = true">
            上传第一首音乐
          </button>
        </div>

        <template v-else>
          <div class="song-list">
            <div class="song-list__head" aria-hidden="true">
              <span>#</span>
              <span>歌曲</span>
              <span>时长</span>
              <span>播放</span>
              <span>上传者</span>
              <span />
            </div>
            <div
              v-for="(music, index) in songs"
              :key="music.musicID"
              class="song-row"
              :class="{ 'song-row--current': isCurrent(music) }"
              role="button"
              tabindex="0"
              :aria-label="`${isCurrent(music) && isPlaying ? '暂停' : '播放'} ${music.title}`"
              @click="playSong(music)"
              @keydown.enter.prevent="onSongKeydown($event, music)"
              @keydown.space.prevent="onSongKeydown($event, music)"
            >
              <div class="song-index">
                <span v-if="!isCurrent(music)" class="song-index__number">{{ page * PAGE_SIZE + index + 1 }}</span>
                <div v-else class="equalizer" :class="{ 'equalizer--paused': !isPlaying }" aria-hidden="true">
                  <span /><span /><span />
                </div>
              </div>

              <img
                class="song-cover"
                :src="musicCoverOrDefault(music)"
                alt=""
                loading="lazy"
                @error="music.hasCover = false"
              >

              <div class="song-info">
                <div class="song-info__title">
                  <span>{{ music.title }}</span>
                  <span v-if="isCurrent(music)" class="song-info__playing">{{ isPlaying ? '正在播放' : '已暂停' }}</span>
                </div>
                <div class="song-info__artist">
                  {{ music.artist || '未知歌手' }}<template v-if="music.album">
                    · {{ music.album }}
                  </template>
                </div>
              </div>

              <div class="song-duration">
                {{ formatDuration(music.durationSec) }}
              </div>
              <div class="song-plays">
                <Icon icon="tabler:player-play-filled" width="13" height="13" />
                {{ music.playCount }}
              </div>
              <div class="song-uploader" :title="music.uploaderName || `用户${music.uploaderID}`">
                {{ music.uploaderName || `用户${music.uploaderID}` }}
              </div>
              <button
                v-if="music.isOwner"
                type="button"
                class="song-delete"
                title="删除音乐"
                aria-label="删除音乐"
                @click.stop="removeSong(music)"
              >
                <Icon icon="tabler:trash" width="16" height="16" />
              </button>
              <span v-else class="song-delete-placeholder" />
            </div>
          </div>

          <div v-if="songs.length > 0" class="pagination">
            <button type="button" :disabled="page === 0" @click="prevPage">
              <Icon icon="tabler:chevron-left" width="16" height="16" />
              上一页
            </button>
            <span>第 {{ page + 1 }} 页</span>
            <button type="button" :disabled="!hasMore" @click="nextPage">
              下一页
              <Icon icon="tabler:chevron-right" width="16" height="16" />
            </button>
          </div>
        </template>
      </section>

      <section v-show="activeTab === 'synth'" aria-label="AI 音乐合成">
        <div v-if="!featureReady" class="tab-loading">
          <LoadingSpinner :size="20" />
          正在加载功能配置…
        </div>
        <SynthesisPanel
          v-else
          :enabled="synthesisEnabled"
          :can-configure="canConfigure"
          @published="onSynthesisPublished"
          @play="playPublished"
        />
      </section>

      <section v-show="activeTab === 'works'" aria-label="我的音乐作品">
        <div v-if="!featureReady" class="tab-loading">
          <LoadingSpinner :size="20" />
          正在加载功能配置…
        </div>
        <MyWorksPanel
          v-else
          :enabled="synthesisEnabled"
          :active="activeTab === 'works'"
          :can-configure="canConfigure"
          @create="goCreate"
          @published="onSynthesisPublished"
          @play="playPublished"
        />
      </section>
    </main>

    <UploadDialog v-model="uploadVisible" @published="onUploadPublished" />
  </div>
</template>

<style scoped lang="scss">
.music-page {
  --music-accent: var(--nova-accent, #2563eb);
  --music-accent-hover: var(--nova-accent-hover, #1d4ed8);
  --music-accent-ink: var(--nova-accent-ink, #fff);
  --music-bg: var(--nova-bg, var(--color-bg, #f5f7fb));
  --music-surface: var(--nova-surface, var(--color-card, #fff));
  --music-soft: var(--nova-surface-2, #f1f5fb);
  --music-tint: var(--nova-accent-tint, #edf4ff);
  --music-ink: var(--nova-ink, var(--color-text, #1e293b));
  --music-muted: var(--nova-muted, var(--color-text-secondary, #64748b));
  --music-line: var(--nova-line, var(--color-border, rgba(71, 85, 105, 0.14)));
  --music-success: var(--nova-success, #059669);
  --music-warning: var(--nova-warning, #d97706);
  --music-danger: var(--nova-danger, #dc2626);
  --music-shadow: var(--nova-shadow, 0 14px 40px rgba(15, 23, 42, 0.055));

  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 22px 16px calc(52px + var(--music-bar-h, 0px));
  color: var(--music-ink);
}

.music-hero {
  position: relative;
  display: flex;
  min-height: 190px;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  overflow: hidden;
  padding: clamp(24px, 4vw, 38px);
  border: 1px solid var(--music-line);
  border-radius: 26px;
  background:
    radial-gradient(circle at 88% 12%, color-mix(in srgb, var(--music-accent) 13%, transparent), transparent 17rem),
    linear-gradient(135deg, var(--music-surface), color-mix(in srgb, var(--music-tint) 58%, var(--music-surface)));
  box-shadow: var(--music-shadow);
}

.music-hero__copy {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.music-hero__eyebrow {
  color: var(--music-accent);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.16em;
}

.music-hero h1 {
  margin: 9px 0 8px;
  font-size: clamp(30px, 5vw, 42px);
  font-weight: 780;
  letter-spacing: -0.045em;
  line-height: 1.1;
}

.music-hero p {
  max-width: 520px;
  margin: 0;
  color: var(--music-muted);
  font-size: 13px;
  line-height: 1.75;
}

.music-hero__presence {
  margin-top: 16px;
}

.music-hero__disc {
  position: relative;
  display: grid;
  width: 132px;
  height: 132px;
  flex: 0 0 132px;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--music-accent) 18%, var(--music-line));
  border-radius: 50%;
  background: color-mix(in srgb, var(--music-surface) 78%, transparent);
  color: var(--music-accent);
  box-shadow: 0 20px 50px color-mix(in srgb, var(--music-accent) 13%, transparent);
}

.music-hero__disc-ring {
  position: absolute;
  inset: 14px;
  border: 1px dashed color-mix(in srgb, var(--music-accent) 28%, transparent);
  border-radius: 50%;
}

.music-tabs {
  display: flex;
  gap: 5px;
  width: fit-content;
  max-width: 100%;
  margin: 20px 0 22px;
  padding: 5px;
  overflow-x: auto;
  border: 1px solid var(--music-line);
  border-radius: 15px;
  background: var(--music-surface);
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.025);
  scrollbar-width: none;
}

.music-tabs button {
  display: inline-flex;
  min-height: 40px;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 16px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: var(--music-muted);
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 160ms ease,
    color 160ms ease,
    box-shadow 160ms ease;

  &:hover {
    color: var(--music-ink);
  }

  &:focus-visible {
    outline: 3px solid color-mix(in srgb, var(--music-accent) 24%, transparent);
    outline-offset: 1px;
  }
}

.music-tabs__item--active {
  background: var(--music-accent);
  color: var(--music-accent-ink) !important;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--music-accent) 20%, transparent);
}

.music-tabs__lock {
  opacity: 0.65;
}

.music-content {
  min-width: 0;
}

.library-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 16px;
}

.library-toolbar__title h2 {
  margin: 0 0 5px;
  font-size: 19px;
  font-weight: 720;
  letter-spacing: -0.02em;
}

.library-toolbar__title p {
  margin: 0;
  color: var(--music-muted);
  font-size: 12px;
}

.library-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.library-search {
  display: flex;
  width: min(290px, 100%);
  height: 40px;
  align-items: center;
  gap: 8px;
  padding: 0 6px 0 12px;
  border: 1px solid var(--music-line);
  border-radius: 12px;
  background: var(--music-surface);
  color: var(--music-muted);

  &:focus-within {
    border-color: var(--music-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--music-accent) 10%, transparent);
  }

  input {
    min-width: 0;
    flex: 1;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--music-ink);
    font-size: 12px;

    &::placeholder {
      color: var(--music-muted);
    }
  }

  button {
    display: grid;
    width: 28px;
    height: 28px;
    flex: none;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--music-muted);
    cursor: pointer;
  }

  .library-search__submit {
    background: var(--music-soft);
    color: var(--music-accent);
  }
}

.library-btn {
  display: inline-flex;
  height: 40px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease,
    color 150ms ease;

  &--secondary {
    border-color: var(--music-line);
    background: var(--music-surface);
    color: var(--music-ink);

    &:hover:not(:disabled) {
      border-color: var(--music-accent);
      color: var(--music-accent);
    }
  }

  &--primary {
    border-color: var(--music-accent);
    background: var(--music-accent);
    color: var(--music-accent-ink);

    &:hover {
      border-color: var(--music-accent-hover);
      background: var(--music-accent-hover);
    }
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
}

.song-list {
  overflow: hidden;
  border: 1px solid var(--music-line);
  border-radius: 18px;
  background: var(--music-surface);
  box-shadow: var(--music-shadow);
}

.song-list__head,
.song-row {
  display: grid;
  grid-template-columns: 34px 50px minmax(0, 1fr) 56px 66px 96px 30px;
  align-items: center;
  gap: 13px;
}

.song-list__head {
  padding: 11px 16px;
  border-bottom: 1px solid var(--music-line);
  background: var(--music-soft);
  color: var(--music-muted);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.04em;

  span:nth-child(3),
  span:nth-child(4),
  span:nth-child(5) {
    text-align: right;
  }
}

.song-row {
  position: relative;
  min-height: 72px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--music-line);
  cursor: pointer;
  transition: background 150ms ease;

  &:last-child {
    border-bottom: 0;
  }

  &:hover,
  &:focus-visible {
    background: var(--music-soft);
    outline: none;
  }

  &:focus-visible {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--music-accent) 45%, transparent);
  }

  &--current {
    background: color-mix(in srgb, var(--music-tint) 62%, var(--music-surface));
  }
}

.song-index {
  display: grid;
  place-items: center;
  color: var(--music-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.song-cover {
  width: 50px;
  height: 50px;
  border-radius: 11px;
  object-fit: cover;
  background: var(--music-soft);
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.1);
}

.song-info {
  min-width: 0;
}

.song-info__title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;

  > span:first-child {
    overflow: hidden;
    font-size: 14px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.song-info__playing {
  flex: none;
  padding: 2px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--music-accent) 11%, transparent);
  color: var(--music-accent);
  font-size: 9px;
  font-weight: 700;
}

.song-row--current .song-info__title > span:first-child {
  color: var(--music-accent);
}

.song-info__artist {
  margin-top: 4px;
  overflow: hidden;
  color: var(--music-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.song-duration,
.song-plays,
.song-uploader {
  color: var(--music-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.song-plays {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
}

.song-uploader {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.song-delete,
.song-delete-placeholder {
  width: 30px;
  height: 30px;
}

.song-delete {
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--music-muted);
  opacity: 0;
  cursor: pointer;
  transition:
    opacity 150ms ease,
    color 150ms ease,
    background 150ms ease;

  .song-row:hover &,
  .song-row:focus-within & {
    opacity: 1;
  }

  &:hover {
    background: color-mix(in srgb, var(--music-danger) 10%, transparent);
    color: var(--music-danger);
  }
}

.equalizer {
  display: inline-flex;
  height: 15px;
  align-items: flex-end;
  gap: 2px;

  span {
    width: 3px;
    border-radius: 2px;
    background: var(--music-accent);
    animation: equalizer-bounce 0.9s ease-in-out infinite;

    &:nth-child(1) {
      height: 60%;
      animation-delay: -0.3s;
    }

    &:nth-child(2) {
      height: 100%;
      animation-delay: -0.15s;
    }

    &:nth-child(3) {
      height: 45%;
    }
  }

  &--paused span {
    animation-play-state: paused;
  }
}

@keyframes equalizer-bounce {
  0%,
  100% {
    transform: scaleY(0.4);
  }
  50% {
    transform: scaleY(1);
  }
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 18px;
  color: var(--music-muted);
  font-size: 12px;

  button {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 4px;
    padding: 7px 11px;
    border: 1px solid var(--music-line);
    border-radius: 10px;
    background: var(--music-surface);
    color: var(--music-ink);
    font-size: 12px;
    cursor: pointer;

    &:hover:not(:disabled) {
      border-color: var(--music-accent);
      color: var(--music-accent);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.4;
    }
  }
}

.library-state,
.tab-loading {
  display: flex;
  min-height: 320px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 32px 20px;
  border: 1px solid var(--music-line);
  border-radius: 20px;
  background: var(--music-surface);
  color: var(--music-muted);
  text-align: center;
}

.library-state__icon {
  display: grid;
  width: 68px;
  height: 68px;
  place-items: center;
  margin-bottom: 16px;
  border-radius: 20px;
  background: var(--music-tint);
  color: var(--music-accent);
}

.library-state h3 {
  margin: 0 0 7px;
  color: var(--music-ink);
  font-size: 17px;
}

.library-state p {
  max-width: 420px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
}

.library-state button {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  padding: 8px 14px;
  border: 1px solid var(--music-line);
  border-radius: 11px;
  background: var(--music-surface);
  color: var(--music-accent);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.library-state--error .library-state__icon {
  background: color-mix(in srgb, var(--music-danger) 10%, transparent);
  color: var(--music-danger);
}

.tab-loading {
  min-height: 260px;
  gap: 10px;
  font-size: 13px;
}

.song-list--loading {
  padding: 4px 0;
}

.skeleton-row {
  cursor: default;
}

.skeleton {
  display: block;
  border-radius: 7px;
  background: linear-gradient(
    90deg,
    var(--music-soft) 25%,
    color-mix(in srgb, var(--music-line) 55%, var(--music-soft)) 50%,
    var(--music-soft) 75%
  );
  background-size: 200% 100%;
  animation: skeleton-shimmer 1.4s ease infinite;
}

.skeleton--index {
  width: 14px;
  height: 12px;
  justify-self: center;
}

.skeleton--cover {
  width: 50px;
  height: 50px;
  border-radius: 11px;
}

.skeleton--info {
  width: min(280px, 80%);
  height: 30px;
}

.skeleton--meta {
  width: 46px;
  height: 12px;
  justify-self: end;
}

@keyframes skeleton-shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

:global(body.dark-mode) .music-page {
  --music-accent: #3d9bff;
  --music-accent-hover: #6db4ff;
  --music-accent-ink: #06182b;
  --music-bg: #0e1116;
  --music-surface: #161b23;
  --music-soft: #1c222c;
  --music-tint: rgba(61, 155, 255, 0.13);
  --music-ink: #eef2f7;
  --music-muted: #8995a6;
  --music-line: #29313d;
  --music-success: #35c48d;
  --music-warning: #f5b53d;
  --music-danger: #ff6b7e;
  --music-shadow: 0 18px 50px rgba(0, 0, 0, 0.2), 0 2px 8px rgba(0, 0, 0, 0.14);
}

@media (max-width: 920px) {
  .library-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .library-actions {
    justify-content: flex-start;
  }

  .library-search {
    flex: 1 1 240px;
  }

  .song-list__head,
  .song-row {
    grid-template-columns: 30px 48px minmax(0, 1fr) 52px 30px;
  }

  .song-list__head span:nth-child(5),
  .song-list__head span:nth-child(6),
  .song-plays,
  .song-uploader {
    display: none;
  }
}

@media (max-width: 600px) {
  .music-page {
    padding: 14px 12px calc(42px + var(--music-bar-h, 0px));
  }

  .music-hero {
    min-height: 176px;
    align-items: flex-start;
    padding: 24px 20px;
    border-radius: 21px;
  }

  .music-hero__disc {
    width: 82px;
    height: 82px;
    flex-basis: 82px;
    margin-top: 4px;

    .iconify {
      width: 36px;
      height: 36px;
    }
  }

  .music-hero__disc-ring {
    inset: 9px;
  }

  .music-hero p {
    max-width: 260px;
    font-size: 12px;
  }

  .music-tabs {
    width: 100%;
    margin: 14px 0 18px;
  }

  .music-tabs button {
    flex: 1;
    padding: 8px 10px;
    font-size: 12px;
  }

  .library-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .library-search {
    grid-column: 1 / -1;
    width: 100%;
  }

  .song-list__head {
    display: none;
  }

  .song-list {
    border-radius: 15px;
  }

  .song-row {
    grid-template-columns: 22px 44px minmax(0, 1fr) 40px 28px;
    min-height: 66px;
    gap: 9px;
    padding: 10px 11px;
  }

  .song-cover {
    width: 44px;
    height: 44px;
    border-radius: 10px;
  }

  .song-info__title > span:first-child {
    font-size: 13px;
  }

  .song-info__playing {
    display: none;
  }

  .song-delete,
  .song-delete-placeholder {
    width: 28px;
    height: 28px;
  }

  .song-delete {
    opacity: 0.65;
  }

  .pagination {
    gap: 10px;
  }
}

@media (max-width: 380px) {
  .music-hero__disc {
    display: none;
  }

  .music-tabs button {
    gap: 5px;
    padding-right: 7px;
    padding-left: 7px;
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .equalizer span,
  .skeleton {
    animation: none !important;
  }
}
</style>
