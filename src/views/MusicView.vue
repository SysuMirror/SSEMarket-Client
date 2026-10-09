<script setup lang="ts">
import type { MusicSummary } from '@/api/music/uploadMusic'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { deleteMusic } from '@/api/music/controlMusic'
import { getMusicList } from '@/api/music/getMusicList'
import { showMsg } from '@/components/MessageBox'
import UploadDialog from '@/components/music/UploadDialog.vue'
import { formatDuration, musicCoverOrDefault, useMusicStore } from '@/store/musicStore'

const PAGE_SIZE = 20

const { current, isPlaying, playMusic, playAll, togglePlay } = useMusicStore()

const isLoading = ref(true)
const songs = ref<MusicSummary[]>([])
const searchInput = ref('')
const searchKeyword = ref('')
const page = ref(0)
const hasMore = ref(false)
const uploadVisible = ref(false)

const isCurrent = (music: MusicSummary) => current.value?.musicID === music.musicID

async function fetchSongs() {
  isLoading.value = true
  try {
    const list = await getMusicList({
      search: searchKeyword.value,
      limit: PAGE_SIZE,
      offset: page.value * PAGE_SIZE,
    })
    songs.value = list
    hasMore.value = list.length === PAGE_SIZE
  }
  catch (err) {
    showMsg(String(err))
  }
  finally {
    isLoading.value = false
  }
}

function search() {
  searchKeyword.value = searchInput.value.trim()
  page.value = 0
  fetchSongs()
}

function prevPage() {
  if (page.value <= 0)
    return
  page.value -= 1
  fetchSongs()
}

function nextPage() {
  if (!hasMore.value)
    return
  page.value += 1
  fetchSongs()
}

function playSong(music: MusicSummary) {
  if (isCurrent(music))
    togglePlay()
  else
    playMusic(music)
}

function playEverything() {
  if (songs.value.length === 0)
    return
  playAll(songs.value, 0)
}

async function removeSong(music: MusicSummary) {
  if (!window.confirm(`确定删除「${music.title}」吗？`))
    return
  try {
    await deleteMusic(music.musicID)
    showMsg('删除成功')
    await fetchSongs()
  }
  catch (err) {
    showMsg(String(err))
  }
}

function onPublished(music: MusicSummary) {
  page.value = 0
  searchKeyword.value = ''
  searchInput.value = ''
  fetchSongs()
  playMusic(music)
}

onMounted(fetchSongs)

const emptyHint = computed(() =>
  searchKeyword.value ? '没有找到相关音乐' : '还没有音乐，来上传第一首吧',
)
</script>

<template>
  <div class="music-view">
    <header class="music-view__toolbar">
      <h1 class="music-view__title">
        <Icon icon="tabler:disc" width="20" height="20" aria-hidden="true" />
        音乐
      </h1>
      <div class="music-view__actions">
        <form
          class="music-view__search"
          @submit.prevent="search"
        >
          <input
            v-model="searchInput"
            type="text"
            placeholder="搜索歌曲 / 歌手 / 专辑"
          >
          <button
            type="submit"
            aria-label="搜索"
          >
            <Icon icon="tabler:search" width="16" height="16" aria-hidden="true" />
          </button>
        </form>
        <button
          type="button"
          class="btn music-view__btn music-view__btn--secondary"
          :disabled="songs.length === 0"
          @click="playEverything"
        >
          <Icon icon="tabler:player-play-filled" width="16" height="16" aria-hidden="true" />
          播放全部
        </button>
        <button
          type="button"
          class="btn music-view__btn"
          @click="uploadVisible = true"
        >
          <Icon icon="tabler:cloud-upload" width="16" height="16" aria-hidden="true" />
          上传音乐
        </button>
      </div>
    </header>

    <div
      v-if="isLoading"
      class="music-view__state"
    >
      加载中…
    </div>

    <template v-else>
      <div
        v-if="songs.length === 0"
        class="music-view__state music-view__state--empty"
      >
        <Icon icon="tabler:music" width="36" height="36" aria-hidden="true" />
        <p>{{ emptyHint }}</p>
      </div>

      <div
        v-else
        class="song-list"
      >
        <div
          v-for="(music, index) in songs"
          :key="music.musicID"
          class="song-row"
          :class="{ current: isCurrent(music) }"
          @click="playSong(music)"
        >
          <div class="index">
            <span
              v-if="!isCurrent(music)"
              class="num"
            >{{ page * PAGE_SIZE + index + 1 }}</span>
            <div
              v-else
              class="equalizer"
              :class="{ paused: !isPlaying }"
            >
              <span /><span /><span />
            </div>
          </div>

          <img
            class="cover"
            :src="musicCoverOrDefault(music)"
            alt="封面"
            loading="lazy"
            @error="music.hasCover = false"
          >

          <div class="info">
            <div class="title">
              {{ music.title }}
            </div>
            <div class="artist">
              {{ music.artist || '未知歌手' }}<template v-if="music.album">
                · {{ music.album }}
              </template>
            </div>
          </div>

          <div class="duration">
            {{ formatDuration(music.durationSec) }}
          </div>
          <div class="plays">
            <Icon icon="tabler:player-play-filled" />
            {{ music.playCount }}
          </div>
          <div class="uploader">
            {{ music.uploaderName || `用户${music.uploaderID}` }}
          </div>

          <button
            v-if="music.isOwner"
            type="button"
            class="delete"
            title="删除"
            @click.stop="removeSong(music)"
          >
            <Icon icon="tabler:trash" />
          </button>
          <span
            v-else
            class="delete-placeholder"
          />
        </div>
      </div>

      <div
        v-if="songs.length > 0"
        class="pagination"
      >
        <button
          type="button"
          class="btn page-btn"
          :disabled="page === 0"
          @click="prevPage"
        >
          <Icon icon="tabler:chevron-left" />
          上一页
        </button>
        <span class="page-info">第 {{ page + 1 }} 页</span>
        <button
          type="button"
          class="btn page-btn"
          :disabled="!hasMore"
          @click="nextPage"
        >
          下一页
          <Icon icon="tabler:chevron-right" />
        </button>
      </div>
    </template>

    <UploadDialog v-model="uploadVisible" @published="onPublished" />
  </div>
</template>

<style lang="scss" scoped>
.music-view {
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 0 2px 32px;
  box-sizing: border-box;
  color: var(--color-text);
}

/* ===== 顶部工具条：标题 + 搜索/操作 ===== */
.music-view__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding: 2px 2px 12px;
}

.music-view__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);

  .iconify {
    color: var(--accent);
  }
}

@media screen and (min-width: 769px) {
  /* PC 端有侧栏「音乐」入口，标题让位于搜索与操作 */
  .music-view__title {
    display: none;
  }
}

.music-view__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* 搜索框：胶囊底 + 无边框，focus 主色描边（参照顶栏搜索） */
.music-view__search {
  display: flex;
  align-items: center;
  height: 36px;
  padding: 0 4px 0 14px;
  background: var(--color-tag-bg);
  border-radius: var(--radius-full);
  transition:
    box-shadow 0.15s ease,
    background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }

  input {
    width: 180px;
    border: none;
    outline: none;
    background: transparent;
    font-size: 13px;
    font-family: inherit;
    color: var(--color-text);

    &::placeholder {
      color: var(--color-text-muted);
    }
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text-secondary);

    &:hover {
      background: var(--color-hover);
      color: var(--accent);
    }
  }
}

.music-view__btn {
  padding: 8px 16px;
  font-size: 13px;
  background: var(--accent);
  color: var(--color-button);

  &:hover:not(:disabled) {
    background: var(--accent-hover);
    color: var(--color-button);
  }

  &--secondary {
    background: var(--color-card);
    color: var(--color-text);
    border: 1px solid var(--color-border);

    &:hover:not(:disabled) {
      background: var(--color-hover);
      color: var(--color-text);
      border-color: var(--color-border);
    }
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

/* ===== 加载 / 空状态 ===== */
.music-view__state {
  padding: 64px 0;
  text-align: center;
  font-size: 14px;
  color: var(--color-text-muted);

  &--empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;

    p {
      margin: 0;
    }
  }
}

/* ===== 歌曲列表：通用内容卡 ===== */
.song-list {
  display: flex;
  flex-direction: column;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.song-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 14px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--color-hover);

    .delete {
      opacity: 0.6;
    }
  }

  &.current .info .title {
    color: var(--accent);
  }

  .index {
    width: 26px;
    text-align: center;
    flex-shrink: 0;

    .num {
      font-size: 12px;
      color: var(--color-text-muted);
      font-variant-numeric: tabular-nums;
    }
  }

  .cover {
    width: 48px;
    height: 48px;
    border-radius: var(--radius-md);
    object-fit: cover;
    flex-shrink: 0;
    background: var(--color-skeleton);
  }

  .info {
    flex: 1;
    min-width: 0;

    .title {
      font-size: 14px;
      font-weight: 600;
      color: var(--color-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .artist {
      font-size: 12px;
      color: var(--color-text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 3px;
    }
  }

  .duration,
  .plays,
  .uploader {
    font-size: 12px;
    color: var(--color-text-secondary);
    flex-shrink: 0;
  }

  .duration {
    width: 48px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .plays {
    width: 64px;
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 3px;
  }

  .uploader {
    width: 90px;
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .delete {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: none;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text-secondary);
    opacity: 0;
    cursor: pointer;
    flex-shrink: 0;
    padding: 0;
    transition:
      opacity 0.15s ease,
      color 0.15s ease,
      background 0.15s ease;

    &:hover {
      opacity: 1;
      background: var(--color-like-soft);
      color: var(--color-like);
    }
  }

  .delete-placeholder {
    width: 30px;
    flex-shrink: 0;
  }
}

/* 相邻行用极淡分割线 */
.song-row + .song-row {
  border-top: 1px solid var(--color-hr);
}

/* 当前曲目跳动条 */
.equalizer {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 14px;

  span {
    width: 3px;
    background: var(--accent);
    border-radius: 1px;
    animation: eq-bounce 0.9s ease-in-out infinite;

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

  &.paused span {
    animation-play-state: paused;
  }
}

@keyframes eq-bounce {
  0%,
  100% {
    transform: scaleY(0.4);
  }

  50% {
    transform: scaleY(1);
  }
}

/* ===== 分页 ===== */
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-top: 18px;

  .page-btn {
    padding: 7px 16px;
    font-size: 13px;
    background: var(--color-card);
    color: var(--color-text);
    border: 1px solid var(--color-border);

    &:hover:not(:disabled) {
      background: var(--color-hover);
      color: var(--color-text);
      border-color: var(--color-border);
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  .page-info {
    font-size: 12px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
}

/* 移动端精简列 */
@media screen and (max-width: 768px) {
  .song-row {
    gap: 12px;
    padding: 10px 12px;

    .uploader,
    .plays {
      display: none;
    }

    .cover {
      width: 44px;
      height: 44px;
    }
  }

  .music-view__search input {
    width: 120px;
  }
}
</style>
