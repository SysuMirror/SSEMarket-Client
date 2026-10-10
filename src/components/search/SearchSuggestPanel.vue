<script setup lang="ts">
import { Icon } from '@iconify/vue'

/**
 * 搜索联想下拉面板：搜索历史 + 大家都在搜，聚焦搜索框时展开。
 * 纯展示组件：选中/删除/清空均通过事件交回宿主处理。
 */
defineProps<{
  history: string[]
  hot: Array<{ query: string }>
}>()

const emit = defineEmits<{
  (e: 'pick', word: string): void
  (e: 'remove', word: string): void
  (e: 'clear-history'): void
}>()
</script>

<template>
  <div class="suggest-panel" @mousedown.prevent>
    <div v-if="history.length" class="suggest-panel__section">
      <div class="suggest-panel__head">
        <span class="suggest-panel__title">搜索历史</span>
        <button type="button" class="suggest-panel__clear" aria-label="清空搜索历史" @click="emit('clear-history')">
          <Icon icon="tabler:trash" width="13" height="13" aria-hidden="true" />
        </button>
      </div>
      <div class="suggest-panel__chips">
        <button
          v-for="word in history"
          :key="word"
          type="button"
          class="suggest-panel__chip"
          @click="emit('pick', word)"
        >
          <Icon icon="tabler:history" width="13" height="13" aria-hidden="true" />
          <span class="suggest-panel__chip-text">{{ word }}</span>
          <span
            class="suggest-panel__chip-remove"
            role="button"
            aria-label="删除该条历史"
            @click.stop="emit('remove', word)"
          >
            <Icon icon="tabler:x" width="11" height="11" aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>

    <div v-if="hot.length" class="suggest-panel__section">
      <div class="suggest-panel__head">
        <span class="suggest-panel__title">大家都在搜</span>
      </div>
      <div class="suggest-panel__hotlist">
        <button
          v-for="(item, i) in hot"
          :key="item.query"
          type="button"
          class="suggest-panel__hot"
          @click="emit('pick', item.query)"
        >
          <span class="suggest-panel__rank" :class="{ 'suggest-panel__rank--hot': i < 3 }">{{ i + 1 }}</span>
          <span class="suggest-panel__hot-text">{{ item.query }}</span>
          <Icon v-if="i < 3" icon="tabler:flame" width="13" height="13" class="suggest-panel__flame" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.suggest-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 60;
  box-sizing: border-box;
  max-height: 60vh;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-float);
}

.suggest-panel__section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.suggest-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.suggest-panel__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.suggest-panel__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.suggest-panel__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.suggest-panel__chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 5px 10px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text);
  font-size: 13px;
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
  }
}

.suggest-panel__chip-text {
  max-width: 12em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.suggest-panel__chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.suggest-panel__hotlist {
  display: flex;
  flex-direction: column;
}

.suggest-panel__hot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
  }
}

.suggest-panel__rank {
  flex-shrink: 0;
  width: 16px;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 700;
  font-style: italic;
  text-align: center;
}

.suggest-panel__rank--hot {
  color: var(--color-like);
}

.suggest-panel__hot-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.suggest-panel__flame {
  flex-shrink: 0;
  color: var(--color-like);
}
</style>
