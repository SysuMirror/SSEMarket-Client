<script setup lang="ts">
import type { RecommendationMode, RecommendationSettings } from '@/api/recommendation'
import { computed, onMounted, ref } from 'vue'
import { getRecommendationSettings, setRecommendationMode } from '@/api/recommendation'
import { showMsg } from '@/components/MessageBox'
import { SettingsGroup, SettingsSubpage } from '@/components/settings'
import { useNewPostsStore } from '@/store/newPostsStore'

const { setRecommendationModeEnabled } = useNewPostsStore()

const recSettings = ref<RecommendationSettings | null>(null)
const recSaving = ref(false)

const recHint = computed(() => {
  const s = recSettings.value
  if (!s)
    return '正在读取推荐设置…'
  if (!s.available)
    return '兴趣画像还在构建中，暂时按时间排序；构建完成后自动生效。'
  if (s.effective === 'recommend')
    return '当前：为你推荐（按浏览、点赞、评论等兴趣排序，优先展示没看过的帖子）。'
  if (s.mode === 'off')
    return '当前：按时间排序（你已关闭个性化推荐）。'
  if (s.mode === 'auto' && s.grayMatched)
    return '当前：按时间排序（已在灰度范围内，但尚未开启）。'
  return '当前：按时间排序（默认）。开启后按你的兴趣推荐。'
})

async function loadRecommendationSettings() {
  recSettings.value = await getRecommendationSettings()
  if (recSettings.value)
    setRecommendationModeEnabled(recSettings.value.effective === 'recommend' || recSettings.value.mode === 'on')
}

async function chooseRecMode(mode: RecommendationMode) {
  if (recSaving.value || recSettings.value?.mode === mode)
    return
  recSaving.value = true
  try {
    const next = await setRecommendationMode(mode)
    if (next) {
      recSettings.value = next
      setRecommendationModeEnabled(next.effective === 'recommend' || next.mode === 'on')
    }
    else {
      showMsg('保存推荐设置失败')
    }
  }
  finally {
    recSaving.value = false
  }
}

onMounted(() => {
  void loadRecommendationSettings()
})
</script>

<template>
  <SettingsSubpage title="推荐流">
    <SettingsGroup title="推荐流">
      <div class="settings-panel">
        <p class="settings-hint">
          {{ recHint }}
        </p>
        <div class="me-rec__modes" role="group" aria-label="推荐模式">
          <button
            type="button"
            class="me-rec__mode"
            :class="{ 'me-rec__mode--active': recSettings?.mode === 'auto' }"
            :aria-pressed="recSettings?.mode === 'auto'"
            :disabled="recSaving"
            @click="chooseRecMode('auto')"
          >
            默认
          </button>
          <button
            type="button"
            class="me-rec__mode"
            :class="{ 'me-rec__mode--active': recSettings?.mode === 'on' }"
            :aria-pressed="recSettings?.mode === 'on'"
            :disabled="recSaving"
            @click="chooseRecMode('on')"
          >
            为你推荐
          </button>
          <button
            type="button"
            class="me-rec__mode"
            :class="{ 'me-rec__mode--active': recSettings?.mode === 'off' }"
            :aria-pressed="recSettings?.mode === 'off'"
            :disabled="recSaving"
            @click="chooseRecMode('off')"
          >
            按时间
          </button>
        </div>
      </div>
    </SettingsGroup>
  </SettingsSubpage>
</template>

<style scoped lang="scss">
.me-rec__modes {
  display: flex;
  gap: 8px;
}

.me-rec__mode {
  flex: 1 1 0;
  padding: 8px 6px;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  background: var(--color-bg);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
  }

  &--active {
    color: #fff;
    background: var(--accent);
    border-color: var(--accent);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}
</style>
