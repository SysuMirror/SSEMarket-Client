<script setup lang="ts">
import type { ResumeItem } from '@/api/resume/types'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getResumes } from '@/api/resume/getResumes'
import ResumeCard from '@/components/card/ResumeCard.vue'

defineOptions({ name: 'ResumeView' })

const router = useRouter()
const route = useRoute()

const isLoading = ref(true)
const resumes = ref<ResumeItem[]>([])
const searchKeyword = ref('')
const tab = ref<'home' | 'my'>('home')

const isMyTab = computed(() => tab.value === 'my' || route.path === '/resume/my')

async function loadResumes() {
  isLoading.value = true
  const sort = isMyTab.value ? 'my' : 'home'
  resumes.value = await getResumes(sort, searchKeyword.value.trim())
  isLoading.value = false
}

function switchTab(next: 'home' | 'my') {
  tab.value = next
  if (next === 'my')
    router.replace('/resume/my')
  else
    router.replace('/resume')
}

function goUpload() {
  router.push('/resume/upload')
}

function goDetail(resume: ResumeItem) {
  router.push(`/resume/${resume.resumeID}`)
}

onMounted(() => {
  if (route.path === '/resume/my')
    tab.value = 'my'
  loadResumes()
})

watch(() => route.path, (path) => {
  tab.value = path === '/resume/my' ? 'my' : 'home'
  loadResumes()
})
</script>

<template>
  <div class="resume-page">
    <header class="resume-page__toolbar">
      <h1 class="resume-page__title">
        简历专区
      </h1>
      <div class="resume-page__tabs" role="group" aria-label="简历列表切换">
        <button
          type="button"
          class="resume-page__tab"
          :class="{ 'resume-page__tab--active': !isMyTab }"
          @click="switchTab('home')"
        >
          全部简历
        </button>
        <button
          type="button"
          class="resume-page__tab"
          :class="{ 'resume-page__tab--active': isMyTab }"
          @click="switchTab('my')"
        >
          我的简历
        </button>
      </div>
    </header>

    <p class="resume-page__subtitle">
      上传与分享简历，支持 PDF、Word、图片格式
    </p>

    <div class="resume-page__actions">
      <form class="resume-page__search" @submit.prevent="loadResumes">
        <input
          v-model="searchKeyword"
          type="search"
          class="resume-page__search-input"
          placeholder="搜索标题、简介或文件名"
        >
        <button type="submit" class="resume-page__search-btn">
          <Icon icon="tabler:search" width="17" height="17" aria-hidden="true" />
          搜索
        </button>
      </form>
      <button type="button" class="resume-page__upload-btn" @click="goUpload">
        <Icon icon="tabler:upload" width="18" height="18" aria-hidden="true" />
        上传简历
      </button>
    </div>

    <div v-if="isLoading" class="resume-page__state">
      加载中…
    </div>
    <div v-else-if="resumes.length === 0" class="resume-page__state">
      <Icon icon="tabler:file-cv" width="36" height="36" aria-hidden="true" />
      <p>{{ isMyTab ? '你还没有上传简历' : '暂无简历，快来上传第一份吧' }}</p>
    </div>
    <div v-else class="resume-page__list">
      <ResumeCard
        v-for="item in resumes"
        :key="item.resumeID"
        :resume="item"
        @view-detail="goDetail"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.resume-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 14px 5rem;
  box-sizing: border-box;
  color: var(--color-text);
}

/* 页头：标题 + 频道 chips（选中态标签灰胶囊） */
.resume-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 2px 0 4px;
}

.resume-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.resume-page__subtitle {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.resume-page__tabs {
  display: flex;
  gap: 6px;
}

.resume-page__tab {
  padding: 6px 15px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active,
  &--active:hover {
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-weight: 700;
  }
}

/* 搜索 + 上传：胶囊搜索框与主色按钮 */
.resume-page__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.resume-page__search {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  height: 38px;
  padding: 0 4px 0 14px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.resume-page__search-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--color-text);
  font-size: 14px;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    outline: none;
  }
}

.resume-page__search-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 14px;
  margin-right: 2px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button, #fff);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--accent-hover);
  }
}

.resume-page__upload-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 38px;
  padding: 0 18px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button, #fff);
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--accent-hover);
  }
}

@media screen and (max-width: 480px) {
  .resume-page__actions {
    flex-direction: column;
    align-items: stretch;
  }

  .resume-page__upload-btn {
    width: 100%;
  }
}

.resume-page__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 空态：居中图标 + 一句话 */
.resume-page__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 48px 16px;
  color: var(--color-text-muted);

  p {
    margin: 0;
    font-size: 14px;
  }
}
</style>
