<script setup lang="ts">
import type { ResumeItem } from '@/api/resume/types'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'

const props = defineProps<{
  resume: ResumeItem
}>()

const emit = defineEmits<{
  viewDetail: [resume: ResumeItem]
}>()

const fileIcon = computed(() => {
  const ext = props.resume.fileExt?.toLowerCase()
  if (ext === 'pdf')
    return 'tabler:file-type-pdf'
  if (ext === 'doc' || ext === 'docx')
    return 'tabler:file-type-doc'
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp' || ext === 'gif')
    return 'tabler:photo'
  return 'tabler:file-cv'
})

const fileSizeText = computed(() => {
  const kb = props.resume.fileSize / 1024
  if (kb < 1024)
    return `${kb.toFixed(1)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
})

function viewDetail() {
  emit('viewDetail', props.resume)
}
</script>

<template>
  <article class="resume-card" @click="viewDetail">
    <div class="resume-card__icon-wrap">
      <Icon :icon="fileIcon" class="resume-card__icon" width="32" height="32" aria-hidden="true" />
    </div>
    <div class="resume-card__body">
      <h3 class="resume-card__title">
        {{ resume.title }}
        <span v-if="resume.isAnonymous" class="resume-card__badge">匿名</span>
      </h3>
      <p v-if="resume.description" class="resume-card__desc">
        {{ resume.description }}
      </p>
      <div class="resume-card__meta">
        <span>{{ resume.uploader }}</span>
        <span class="resume-card__dot">·</span>
        <span>{{ fileSizeText }}</span>
        <span class="resume-card__dot">·</span>
        <span>{{ resume.viewNum }} 次浏览</span>
        <span class="resume-card__dot">·</span>
        <span>{{ resume.downloadNum }} 次下载</span>
      </div>
      <div class="resume-card__footer">
        <span class="resume-card__type">{{ resume.fileExt?.toUpperCase() || '文件' }}</span>
        <span class="resume-card__time">{{ resume.createdAt }}</span>
      </div>
    </div>
  </article>
</template>

<style scoped lang="scss">
/* 文档式简历卡：轻卡片，hover 浮起 */
.resume-card {
  display: flex;
  gap: 0.85rem;
  padding: 12px 14px;
  border-radius: var(--radius-lg);
  border: none;
  background: var(--color-card);
  color: var(--color-text);
  cursor: pointer;
  box-shadow: var(--color-card-shadow);
  transition:
    box-shadow 0.15s ease,
    transform 0.15s ease;

  &:hover {
    box-shadow: var(--color-card-hover-shadow);
    transform: translateY(-1px);
  }
}

/* 文件类型图标位：主色软底 */
.resume-card__icon-wrap {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
}

.resume-card__icon {
  color: var(--accent);
}

.resume-card__body {
  flex: 1;
  min-width: 0;
}

.resume-card__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 匿名徽标：标签灰胶囊 */
.resume-card__badge {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 500;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  border: none;
}

.resume-card__desc {
  margin: 0.35rem 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

/* 元信息：12px 次要灰 */
.resume-card__meta {
  margin-top: 0.5rem;
  font-size: 12px;
  color: var(--color-text-secondary);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem;
}

.resume-card__dot {
  opacity: 0.6;
}

.resume-card__footer {
  margin-top: 0.45rem;
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.resume-card__type {
  font-weight: 600;
  letter-spacing: 0.02em;
}

.resume-card__time {
  color: var(--color-text-muted);
}
</style>
