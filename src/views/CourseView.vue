<script setup lang="ts">
import type { Tag } from '@/api/info/getTeacher'

import { Icon } from '@iconify/vue'
import {
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import { getTeachers } from '@/api/info/getTeacher'
import PostList from '@/components/PostList.vue'
import { usePostListCache } from '@/composables/usePostListCache'
import { usePostView } from '@/composables/usePostView'
import { usePostStore } from '@/store/postStore'
import { setWindowScrollY } from '@/utils/windowScroll'

defineOptions({
  name: 'CourseView',
})

const tag = ref('')
const teachers = reactive<Tag[]>([])

const { changeTo, refreshPosts } = usePostStore()
const view = usePostView()
const { posts, isLoading, hasMore, initialize, update } = view

usePostListCache(view)

onMounted(async () => {
  setWindowScrollY(0)
  await initialize('课程专区')
  const resp = await getTeachers()
  teachers.splice(0, teachers.length, ...resp)
})
watch(tag, async (newTag) => {
  refreshPosts()
  changeTo('课程专区', newTag)
  hasMore.value = true
  await update()
})
</script>

<template>
  <!-- 根类名双写：特异性压过 DefaultLayout 的 `.content:not(.content--layout-fill) > *`，
       否则下方 max-width 会被布局层的 max-width:100% 覆盖（样式注入更晚，同分特异胜出） -->
  <div class="course-page course-page w-full">
    <header class="course-page__toolbar">
      <h2 class="course-page__title">
        课程专区
      </h2>
      <div class="course-page__picker">
        <span class="course-page__hint">请选择你的老师，不选也没关系</span>
        <label class="course-page__select-wrap">
          <select
            id="teacher"
            v-model="tag"
            class="course-page__select"
            aria-label="选择老师"
          >
            <option
              v-for="teacher in teachers"
              :key="teacher.TagID"
              :value="teacher.Name"
            >
              {{ teacher.Name }}
            </option>
          </select>
          <Icon icon="tabler:chevron-down" width="14" height="14" class="course-page__select-caret" aria-hidden="true" />
        </label>
      </div>
    </header>
    <PostList :posts="posts" :is-loading="isLoading" :has-more="hasMore" @bottom="update" />
  </div>
</template>

<style scoped lang="scss">
/* 双写根类把特异性抬到与布局层打平；本页样式注入更晚，同分特异后者胜出。
   内容列 ~900 居中，与下方瀑布流卡片列同宽 */
.course-page.course-page {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  box-sizing: border-box;
  color: var(--color-text);
}

.course-page__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 2px 2px 10px;
}

.course-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.course-page__picker {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.course-page__hint {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.course-page__select-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

/* 老师筛选：浅灰胶囊下拉 */
.course-page__select {
  min-height: 32px;
  max-width: 180px;
  margin: 0;
  padding: 4px 30px 4px 12px;
  font-size: 13px;
  font-family: inherit;
  color: var(--color-text);
  background: var(--color-tag-bg);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  appearance: none;
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;

  &:focus {
    outline: none;
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.course-page__select-caret {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--color-text-secondary);
  pointer-events: none;
}

@media screen and (max-width: 480px) {
  .course-page__hint {
    display: none;
  }
}
</style>
