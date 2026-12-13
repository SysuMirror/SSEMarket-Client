<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { ref, useTemplateRef } from 'vue'
import { useHeaderSearch } from '@/composables/useHeaderSearch'
import { useSearchHistory } from '@/composables/useSearchHistory'
import SearchSuggestPanel from '@/components/search/SearchSuggestPanel.vue'

const sinfo = useTemplateRef<HTMLInputElement>('sinfo')
const {
  isSmartSearchMode,
  onSearchInput,
  search,
  searchPlaceholder,
  searchPlaceholderCandidates,
  showRollingPlaceholder,
  toggleSearchMode,
} = useHeaderSearch(sinfo)

const { items: historyItems, removeSearchHistory, clearSearchHistory } = useSearchHistory()

/** 聚焦/输入时展开联想面板（历史 + 热词直达）；面板自身阻止 mousedown 默认行为，点击面板项不会因失焦而先关闭 */
const suggestOpen = ref(false)

function openSuggest() {
  suggestOpen.value = true
}

function closeSuggest() {
  suggestOpen.value = false
}

function pickWord(word: string) {
  if (sinfo.value) {
    sinfo.value.value = word
    onSearchInput({ target: sinfo.value } as unknown as Event)
  }
  closeSuggest()
  search()
}

function searchFromPlaceholder() {
  closeSuggest()
  search()
}
</script>

<template>
  <div class="top-bar">
    <RouterLink to="/" class="top-bar__brand" aria-label="SSE MARKET 首页">
      <img src="/favicon-32x32.png" alt="" class="top-bar__logo" aria-hidden="true">
      <span class="top-bar__brand-name">SSE MARKET</span>
    </RouterLink>

    <form class="top-bar__search" @submit.prevent="searchFromPlaceholder">
      <label class="top-bar__search-wrap" for="sinfo">
        <input
          id="sinfo"
          ref="sinfo"
          name="sinfo"
          class="top-bar__search-input"
          autocomplete="off"
          @input="onSearchInput"
          @focus="openSuggest"
          @blur="closeSuggest"
          @keydown.esc="closeSuggest"
        >
        <button
          type="button"
          class="top-bar__search-mode"
          :class="{ 'top-bar__search-mode--on': isSmartSearchMode }"
          :title="isSmartSearchMode ? '已开启智能检索，点击切回普通' : '普通检索，点击开启智能'"
          :aria-pressed="isSmartSearchMode"
          aria-label="切换智能检索"
          @click.stop="toggleSearchMode"
        >
          <Icon icon="tabler:sparkles" width="17" height="17" aria-hidden="true" />
        </button>
        <Transition name="hot-query-roll" mode="out-in">
          <span v-if="showRollingPlaceholder" :key="searchPlaceholder" class="top-bar__search-placeholder">
            {{ searchPlaceholder }}
          </span>
        </Transition>
        <button type="submit" class="top-bar__search-submit" aria-label="搜索">
          <Icon icon="tabler:search" width="19" height="19" aria-hidden="true" />
        </button>

        <SearchSuggestPanel
          v-if="suggestOpen && (historyItems.length || searchPlaceholderCandidates.length)"
          :history="historyItems"
          :hot="searchPlaceholderCandidates.map(q => ({ query: q }))"
          :smart-mode="isSmartSearchMode"
          @pick="pickWord"
          @remove="removeSearchHistory"
          @clear-history="clearSearchHistory"
          @toggle-mode="toggleSearchMode"
        />
      </label>
    </form>

  </div>
</template>

<style lang="scss" scoped>
.top-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--layout-nav-h);
  min-height: var(--layout-nav-h);
  box-sizing: border-box;
  padding: 0 20px;
  background: transparent;
}

/* 窄屏兜底：该组件主要服务于 PC，但被小窗口复用时不允许溢出 */
@media screen and (max-width: 768px) {
  .top-bar {
    gap: 8px;
    padding: 0 12px;
  }

  .top-bar__brand-name {
    display: none;
  }

  .top-bar__search-input,
  .top-bar__search-placeholder {
    padding-right: 44px;
  }

  .top-bar__search-placeholder {
    right: 44px;
  }

  .top-bar__search-mode {
    display: none;
  }
}

.top-bar__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  text-decoration: none;
}

.top-bar__logo {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  object-fit: contain;
}

.top-bar__brand-name {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 1px;
  color: var(--accent);
}

/* 居中胶囊搜索框 */
.top-bar__search {
  flex: 1;
  display: flex;
  justify-content: center;
  min-width: 0;
}

.top-bar__search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 560px;
  height: 40px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.top-bar__search-input {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 0 76px 0 18px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: 14px;

  &::placeholder {
    color: var(--color-text-muted);
  }
}

/* 智能检索开关：sparkles 图标，普通态弱化、智能态主题色点亮 */
.top-bar__search-mode {
  position: absolute;
  right: 42px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--on,
  &--on:hover {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
}

.top-bar__search-placeholder {
  position: absolute;
  left: 18px;
  right: 76px;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1;
  white-space: nowrap;
  text-overflow: ellipsis;
  pointer-events: none;
}

.top-bar__search-submit {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

/* 滚动热词占位动画（沿用原 PcHeader） */
.hot-query-roll-enter-active,
.hot-query-roll-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}

.hot-query-roll-enter-from {
  opacity: 0;
  transform: translateY(55%);
}

.hot-query-roll-leave-to {
  opacity: 0;
  transform: translateY(-55%);
}
</style>
