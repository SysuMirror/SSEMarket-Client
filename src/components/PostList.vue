<script setup lang="ts">
import type { Post } from '@/types/post'
import { computed, onUnmounted, useTemplateRef, watch } from 'vue'
import { distributeIntoColumns, useWaterfallColumns } from '@/composables/useWaterfall'
import PostCard from './card/PostCard.vue'

const { isDense, posts = [], isLoading = false, hasMore = true, newPostIds = [], layout = 'waterfall' } = defineProps<{
  isDense?: boolean
  posts?: Post[]
  isLoading?: boolean
  hasMore?: boolean
  newPostIds?: number[]
  /** waterfall：瀑布流（默认）；list：单列列表 */
  layout?: 'waterfall' | 'list'
}>()

const emits = defineEmits(['bottom', 'pinChange'])

const root = useTemplateRef('root')
const bottom = useTemplateRef('bottom')
let observer: IntersectionObserver

const isWaterfall = computed(() => layout === 'waterfall' && !isDense)
const columnCount = useWaterfallColumns(root)

/** 估算卡片高度权重：有封面 > 纯文字；热门评论/长标题略增 */
function postWeight(post: Post) {
  let weight = 1
  const hasCover = !!(post.Photos && post.Photos.split('|').filter(Boolean).length)
    || !!(post.Content && post.Content.includes('!['))
  if (hasCover)
    weight += 1.35
  if (post.HotComment)
    weight += 0.2
  if ((post.Title || '').length > 24)
    weight += 0.25
  return weight
}

const columns = computed(() => {
  if (!isWaterfall.value)
    return [posts]
  return distributeIntoColumns(posts, columnCount.value, postWeight)
})

function startObserver() {
  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting)
          emits('bottom')
      })
    },
    {
      root: null,
      rootMargin: '240px 0px',
      threshold: 0,
    },
  )
  if (bottom.value)
    observer.observe(bottom.value)
}

function endObserver() {
  if (observer) {
    observer.disconnect()
  }
}

watch(
  () => bottom.value,
  (newValue) => {
    if (newValue) {
      endObserver()
      startObserver()
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  endObserver()
})
</script>

<template>
  <div ref="root" class="feed-list">
    <div v-if="isWaterfall" class="feed-list__columns">
      <div v-for="(column, ci) in columns" :key="ci" class="feed-list__col">
        <PostCard
          v-for="post in column"
          :key="post.PostID"
          :is-new="newPostIds.includes(post.PostID)"
          :post="post"
          @pin-change="emits('pinChange', $event)"
        />
      </div>
    </div>
    <template v-else>
      <PostCard
        v-for="post in posts"
        :key="post.PostID"
        class="feed-list__item"
        :is-dense="isDense"
        :is-new="newPostIds.includes(post.PostID)"
        :post="post"
        @pin-change="emits('pinChange', $event)"
      />
    </template>
    <div
      v-if="hasMore"
      ref="bottom"
      class="feed-list__footer"
      :class="{ 'feed-list__footer--loading': isLoading }"
    >
      {{ isLoading ? '加载中…' : '' }}
    </div>
    <div v-else-if="posts.length" class="feed-list__footer">
      到底啦～
    </div>
  </div>
</template>
