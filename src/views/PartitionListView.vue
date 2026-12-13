<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { TEXT_COVER_COLORS } from '@/composables/useDetailCover'
import { CONTENT_PARTITIONS } from '@/constants/partitions'

const partitions = CONTENT_PARTITIONS

/** 分区名 → 封面水印图标（语义映射表；未收录的分区回落到通用图标） */
const PARTITION_COVER_ICONS: Record<string, string> = {
  学习交流: 'tabler:school',
  生活日常: 'tabler:coffee',
  社团活动: 'tabler:confetti',
  实习就业: 'tabler:briefcase',
  期末资料: 'tabler:file-text',
  宿舍生活: 'tabler:home',
  技术分享: 'tabler:code',
  课程专区: 'tabler:book',
  组团捞人: 'tabler:user-plus',
  其他: 'tabler:dots',
  // 预留常见分区，兜底之外尽量语义化
  表白墙: 'tabler:heart',
  二手: 'tabler:shopping-bag',
}
const FALLBACK_COVER_ICON = 'tabler:category'

function coverIconFor(name: string): string {
  return PARTITION_COVER_ICONS[name] ?? FALLBACK_COVER_ICON
}

/** 按分区名稳定哈希取浅彩底色（复用信息流文字帖封面同一套 6 色色板） */
function coverColorFor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0
  }
  return TEXT_COVER_COLORS[(hash >>> 0) % TEXT_COVER_COLORS.length]
}

/** 跳转目标与原「进入分区」按钮完全一致：/partition/:name */
function partitionTarget(name: string): string {
  return `/partition/${encodeURIComponent(name)}`
}

function stickerFor(sticker?: string): string {
  return sticker ? `${import.meta.env.BASE_URL}${sticker.replace(/^\//, '')}` : ''
}
</script>

<template>
  <!-- 根类名双写：特异性压过 DefaultLayout 的 `.content:not(.content--layout-fill) > *`，
       否则页面 max-width 会被布局层的 max-width:100% 覆盖（样式注入更晚，同分特异胜出） -->
  <div class="partitions-page partitions-page">
    <header class="partitions-page__header">
      <h2 class="partitions-page__title">
        分区广场
      </h2>
      <p class="partitions-page__subtitle">
        挑一个分区进去，看看大家都在聊什么。
      </p>
    </header>
    <div class="partitions-page__grid">
      <!-- 整卡即链接，hover 浮起即可点暗示，不再放按钮 -->
      <RouterLink
        v-for="p in partitions"
        :key="p.key"
        :to="partitionTarget(p.name)"
        class="partition-card"
      >
        <div
          class="partition-card__cover"
          :style="{ '--cover-bg': coverColorFor(p.name) }"
        >
          <img
            v-if="p.sticker"
            :src="stickerFor(p.sticker)"
            class="partition-card__sticker"
            alt=""
            aria-hidden="true"
          >
          <Icon
            v-else
            :icon="coverIconFor(p.name)"
            class="partition-card__watermark"
            width="76"
            height="76"
            aria-hidden="true"
          />
          <span class="partition-card__cover-name">{{ p.name }}</span>
        </div>
        <div class="partition-card__body">
          <h3 class="partition-card__name">
            {{ p.name }}
          </h3>
          <p class="partition-card__desc">
            {{ p.description }}
          </p>
        </div>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped lang="scss">
/* 双写根类把特异性抬到与布局层打平；本页样式注入更晚，同分特异后者胜出 */
.partitions-page.partitions-page {
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 6px 2px 24px;
  box-sizing: border-box;
  color: var(--color-text);
}

.partitions-page__header {
  padding: 0 2px 12px;
}

.partitions-page__title {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.partitions-page__subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

.partitions-page__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  width: 100%;
}

@media screen and (min-width: 520px) {
  .partitions-page__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media screen and (min-width: 840px) {
  .partitions-page__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* 分区卡：整卡可点，静置近无影，hover 才浮起 */
.partition-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  color: var(--color-text);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;

  /* 覆盖全局 a / a:hover 的链接色，卡片文字保持中性色 */
  &:hover {
    transform: translateY(-1px);
    box-shadow: var(--color-card-hover-shadow);
    color: var(--color-text);
  }
}

/* 封面：按分区名稳定轮换的浅彩底 + 居中大字分区名 + 淡图标水印 */
.partition-card__cover {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--cover-bg, var(--color-tag-bg));
  overflow: hidden;
}

.partition-card__sticker {
  position: absolute;
  right: -10px;
  bottom: -14px;
  width: 116px;
  height: 116px;
  object-fit: cover;
  border-radius: 22px;
  opacity: 0.2;
  mix-blend-mode: multiply;
  pointer-events: none;
  transform: rotate(-6deg);
  transition:
    transform 0.35s ease,
    opacity 0.35s ease;
}

.partition-card:hover .partition-card__sticker {
  opacity: 0.28;
  transform: rotate(0deg) scale(1.04);
}

:global(body.dark-mode) .partition-card__sticker {
  mix-blend-mode: screen;
  opacity: 0.16;
}

/* 暗色下浅彩压暗：与卡片底色混合，避免大面积高亮色块 */
:global(body.dark-mode) .partition-card__cover {
  background: color-mix(in srgb, var(--cover-bg, var(--color-card)) 24%, var(--color-card));
}

.partition-card__watermark {
  position: absolute;
  right: -10px;
  bottom: -12px;
  color: rgba(0, 0, 0, 0.09);
  transition: transform 0.4s ease;
}

:global(body.dark-mode) .partition-card__watermark {
  color: rgba(255, 255, 255, 0.12);
}

.partition-card:hover .partition-card__watermark {
  transform: scale(1.06);
}

.partition-card__cover-name {
  position: relative;
  padding: 0 12px;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 1px;
  color: var(--color-text);
}

.partition-card__body {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.partition-card__name {
  margin: 0 0 4px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--color-text);
}

.partition-card__desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
