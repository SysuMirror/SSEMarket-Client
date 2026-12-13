<script setup lang="ts">
import type { HeatPost } from '@/api/browse/getPost'

import { Icon } from '@iconify/vue'
import { onMounted, shallowRef } from 'vue'
import { getHeatPosts } from '@/api/browse/getPost'
import { showMsg } from '@/components/MessageBox'

const heatPosts = shallowRef<HeatPost[]>([])

onMounted(async () => {
  try {
    heatPosts.value = await getHeatPosts()
  }
  catch (e) {
    showMsg(`获取热帖失败:${e}`)
  }
})
</script>

<template>
  <section class="heat-list" aria-label="热榜">
    <header class="heat-list__head">
      <Icon icon="tabler:flame" class="heat-list__flame" width="22" height="22" aria-hidden="true" />
      <h2 id="heat" class="heat-list__title">
        热榜
      </h2>
    </header>
    <!-- 行式条目：名次徽标 + 标题 + 热度 -->
    <ol class="heat-list__rows">
      <li
        v-for="(post, index) in heatPosts"
        :key="post.PostID"
        class="heat-list__item"
      >
        <RouterLink
          class="heat-list__row"
          :to="`/postdetail/${post.PostID}`"
        >
          <span
            class="heat-list__rank"
            :class="{
              'heat-list__rank--first': index === 0,
              'heat-list__rank--podium': index === 1 || index === 2,
            }"
          >
            {{ index + 1 }}
          </span>
          <span class="heat-list__name">{{ post.Title }}</span>
          <span class="heat-list__heat">
            <Icon icon="tabler:flame" width="13" height="13" aria-hidden="true" />
            {{ post.Heat }}
          </span>
        </RouterLink>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss">
.heat-list {
  width: 100%;
  box-sizing: border-box;
  color: var(--color-text);
}

.heat-list__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 2px 10px;
}

.heat-list__flame {
  color: var(--color-like);
}

.heat-list__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

/* 条目收在一张内容卡里，行间用极淡分割线 */
.heat-list__rows {
  list-style: none;
  margin: 0;
  padding: 0;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.heat-list__item + .heat-list__item {
  border-top: 1px solid var(--color-hr);
}

.heat-list__row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 10px 14px;
  text-decoration: none;
  color: inherit;
  transition: background 0.15s ease;

  &:hover {
    background: var(--color-hover);
  }
}

/* 名次徽标：前三名 soft 底胶囊（第一名点缀红，二三名主色），其余弱化数字 */
.heat-list__rank {
  flex-shrink: 0;
  min-width: 24px;
  padding: 2px 6px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  color: var(--color-text-muted);
  box-sizing: border-box;

  &--first {
    color: var(--color-like);
    background: var(--color-like-soft);
  }

  &--podium {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.heat-list__name {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.heat-list__heat {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
</style>
