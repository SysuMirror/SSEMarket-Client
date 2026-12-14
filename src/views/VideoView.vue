<script setup lang="ts">
import type { PublicVideo } from '@/types/video'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { getVideos } from '@/api/video/getVideos'
import VideoCard from '@/components/video/VideoCard.vue'

defineOptions({
  name: 'VideoView',
})

const PAGE_SIZE = 12

const videos = ref<PublicVideo[]>([])
const total = ref(0)
const page = ref(1)
const keyword = ref('')
const searchInput = ref('')
const isLoading = ref(true)
const error = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadVideos() {
  isLoading.value = true
  error.value = ''
  try {
    const data = await getVideos({
      page: page.value,
      pageSize: PAGE_SIZE,
      keyword: keyword.value,
    })
    videos.value = data.list
    total.value = data.total
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '视频加载失败'
  }
  finally {
    isLoading.value = false
  }
}

function search() {
  keyword.value = searchInput.value.trim()
  page.value = 1
  loadVideos()
}

function changePage(next: number) {
  if (next < 1 || next > totalPages.value || next === page.value)
    return
  page.value = next
  loadVideos()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(loadVideos)
</script>

<template>
  <div class="video-view">
    <div class="video-view__head">
      <div>
        <h1 class="video-view__title">视频</h1>
        <p class="video-view__count">共 {{ total }} 个视频</p>
      </div>
      <form class="video-view__search" @submit.prevent="search">
        <input v-model="searchInput" type="search" placeholder="搜索视频" aria-label="搜索视频">
        <button type="submit" aria-label="搜索">
          <Icon icon="tabler:search" width="18" height="18" aria-hidden="true" />
        </button>
      </form>
    </div>

    <div v-if="isLoading" class="video-view__state" aria-live="polite">
      加载中…
    </div>
    <div v-else-if="error" class="video-view__state" aria-live="assertive">
      <p>{{ error }}</p>
      <button type="button" class="video-view__retry" @click="loadVideos">
        重试
      </button>
    </div>
    <div v-else-if="videos.length === 0" class="video-view__state video-view__state--empty">
      <Icon icon="tabler:video-off" width="36" height="36" aria-hidden="true" />
      <p>暂无视频</p>
    </div>
    <template v-else>
      <div class="video-grid">
        <VideoCard v-for="video in videos" :key="video.videoID" :video="video" />
      </div>
      <nav v-if="totalPages > 1" class="video-view__pagination" aria-label="视频分页">
        <button type="button" class="video-view__page-btn" :disabled="page === 1" @click="changePage(page - 1)">
          上一页
        </button>
        <span class="video-view__page-info">{{ page }} / {{ totalPages }}</span>
        <button type="button" class="video-view__page-btn" :disabled="page === totalPages" @click="changePage(page + 1)">
          下一页
        </button>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.video-view {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 2px 40px;
  box-sizing: border-box;
  color: var(--color-text);
}

/* ===== 顶部：标题 + 搜索 ===== */
.video-view__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px 20px;
  padding: 2px 2px 16px;
}

.video-view__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.video-view__count {
  margin: 6px 0 0;
  color: var(--color-text-secondary);
  font-size: 13px;
}

/* 搜索框：胶囊底 + 无边框，focus 主色描边 */
.video-view__search {
  display: flex;
  align-items: center;
  height: 38px;
  min-width: 220px;
  padding: 0 4px 0 14px;
  background: var(--color-tag-bg);
  border-radius: var(--radius-full);
  transition:
    box-shadow 0.15s ease,
    background 0.15s ease;
}

.video-view__search:focus-within {
  background: var(--color-card);
  box-shadow: 0 0 0 1.5px var(--accent);
}

.video-view__search input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 14px;
  font-family: inherit;
  color: var(--color-text);
}

.video-view__search input::placeholder {
  color: var(--color-text-muted);
}

.video-view__search button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.video-view__search button:hover {
  background: var(--color-hover);
  color: var(--accent);
}

/* ===== 视频网格 ===== */
.video-grid {
  display: grid;
  /* 手机也两列起：视频封面 16:9 在 180px 列宽下依然可辨，
     单列全宽卡在窄屏上留白过大、信息密度过低 */
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 10px;
}

/* ===== 加载 / 错误 / 空状态 ===== */
.video-view__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 280px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}

.video-view__state p {
  margin: 0;
}

.video-view__retry {
  padding: 7px 18px;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease;
}

.video-view__retry:hover {
  background: var(--accent-hover);
  color: var(--color-button);
}

/* ===== 分页 ===== */
.video-view__pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-top: 24px;
}

.video-view__page-info {
  color: var(--color-text-secondary);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.video-view__page-btn {
  min-width: 72px;
  padding: 8px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-card);
  color: var(--color-text);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease;
}

.video-view__page-btn:hover:not(:disabled) {
  background: var(--color-hover);
}

.video-view__page-btn:disabled {
  color: var(--color-text-muted);
  background: var(--color-card);
  cursor: not-allowed;
  opacity: 0.6;
}

@media (min-width: 1024px) {
  .video-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 16px;
  }
}

@media (max-width: 640px) {
  .video-view {
    padding: 0 0 34px;
  }

  .video-view__head {
    align-items: stretch;
    flex-direction: column;
    gap: 14px;
  }

  .video-view__search {
    min-width: 0;
  }
}
</style>
