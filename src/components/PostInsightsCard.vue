<script setup lang="ts">
import type { AssistPostData, AssistReference } from '@/api/assist'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchAssistPost } from '@/api/assist'
import MarkdownContainer from '@/components/MarkdownContainer.vue'
import { useFeatureFlagStore } from '@/store/featureFlagStore'

const props = defineProps<{ postId: number }>()

const features = useFeatureFlagStore()
const data = ref<AssistPostData | null>(null)
const loading = ref(true)
const error = ref('')
const expanded = ref(false)
let controller: AbortController | null = null
let requestVersion = 0
let mounted = true

const sourceInfo = computed(() => {
  switch (data.value?.sources_type) {
    case 'web':
      return { icon: 'tabler:world', label: '站外搜索' }
    case 'mixed':
      return { icon: 'tabler:layers-intersect', label: '综合来源' }
    default:
      return { icon: 'tabler:database', label: '站内讨论' }
  }
})

const similarPosts = computed<AssistReference[]>(() => {
  const seen = new Set<number>()
  return (data.value?.references || []).filter((reference) => {
    if (!reference.postID || seen.has(reference.postID))
      return false
    seen.add(reference.postID)
    return true
  }).slice(0, 6)
})

const summary = computed(() => {
  const answer = data.value?.answer || ''
  const lines = answer.split(/\r?\n/)
  for (const line of lines) {
    const text = line.trim()
    if (!text || /^#{1,6}\s/.test(text) || /^[-*+]\s+/.test(text) || /^\d+[.)]\s+/.test(text))
      continue
    if (/相关帖子|参考资料|引用来源/.test(text))
      continue
    const plain = text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`>#]/g, '')
      .trim()
    if (plain.length >= 12)
      return plain.length > 180 ? `${plain.slice(0, 180)}…` : plain
  }
  return ''
})

const keyPoints = computed(() => {
  const answer = data.value?.answer || ''
  const points: string[] = []
  for (const line of answer.split(/\r?\n/)) {
    if (/相关帖子|参考资料|引用来源/.test(line))
      break
    const trimmed = line.trim()
    const prefix = trimmed.match(/^(?:[-*+]|\d+[.)])\s+/)
    if (!prefix)
      continue
    const point = trimmed
      .slice(prefix[0].length)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`]/g, '')
      .trim()
    if (point && point.length <= 160 && !points.includes(point))
      points.push(point)
    if (points.length === 4)
      break
  }
  return points
})

const cachedAt = computed(() => {
  const raw = data.value?.created_at
  if (!raw)
    return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime()))
    return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
})

async function loadInsights() {
  controller?.abort()
  const current = new AbortController()
  controller = current
  const version = ++requestVersion
  loading.value = true
  error.value = ''
  data.value = null
  expanded.value = false
  try {
    const result = await fetchAssistPost(props.postId, {
      signal: current.signal,
      throwOnError: true,
    })
    if (!mounted || version !== requestVersion)
      return
    data.value = result
  }
  catch (cause) {
    if (!mounted || version !== requestVersion || current.signal.aborted)
      return
    error.value = cause instanceof Error ? cause.message : 'AI 解读读取失败，请稍后重试'
  }
  finally {
    if (mounted && version === requestVersion)
      loading.value = false
  }
}

watch(() => props.postId, () => {
  if (features.isEnabled('post.ai.enabled'))
    void loadInsights()
})

onMounted(() => {
  if (features.isEnabled('post.ai.enabled'))
    void loadInsights()
})

onBeforeUnmount(() => {
  mounted = false
  requestVersion += 1
  controller?.abort()
})
</script>

<template>
  <section
    v-if="features.isEnabled('post.ai.enabled')"
    class="post-insights"
    aria-label="AI 帖子解读"
    :aria-busy="loading"
  >
    <template v-if="loading">
      <div class="post-insights__skeleton" role="status" aria-label="正在读取 AI 解读">
        <span class="post-insights__skeleton-line post-insights__skeleton-line--short" />
        <span class="post-insights__skeleton-line" />
        <span class="post-insights__skeleton-line" />
        <span class="post-insights__skeleton-line post-insights__skeleton-line--medium" />
      </div>
    </template>

    <div v-else-if="error" class="post-insights__state" role="alert">
      <span class="post-insights__state-icon">
        <Icon icon="tabler:sparkles" width="20" height="20" />
      </span>
      <div>
        <b>AI 解读暂时没有加载出来</b>
        <p>{{ error }}</p>
      </div>
      <button type="button" class="post-insights__retry" @click="loadInsights">
        <Icon icon="tabler:refresh" width="14" height="14" />
        重试
      </button>
    </div>

    <div v-else-if="!data" class="post-insights__state post-insights__state--empty">
      <span class="post-insights__state-icon">
        <Icon icon="tabler:sparkles" width="20" height="20" />
      </span>
      <div>
        <b>这篇帖子还没有 AI 解读</b>
        <p>解读会在内容生成后保存到这里，稍后再来看看吧。</p>
      </div>
    </div>

    <template v-else>
      <header class="post-insights__head">
        <div class="post-insights__title">
          <span class="post-insights__mark">
            <Icon icon="tabler:sparkles" width="18" height="18" />
          </span>
          <div>
            <h2>AI 解读</h2>
            <p>换个视角，快速理解这篇讨论</p>
          </div>
        </div>
        <span class="post-insights__source">
          <Icon :icon="sourceInfo.icon" width="13" height="13" />
          {{ sourceInfo.label }}
        </span>
      </header>

      <div class="post-insights__content">
        <div class="post-insights__overview">
          <div class="post-insights__summary">
            <span class="post-insights__eyebrow">内容速览</span>
            <p>{{ summary || '这篇讨论已生成解读，展开可查看完整内容。' }}</p>
          </div>

          <div v-if="keyPoints.length" class="post-insights__points">
            <span class="post-insights__eyebrow">关键要点</span>
            <ul>
              <li v-for="(point, index) in keyPoints" :key="index">
                <span class="post-insights__point-index">{{ index + 1 }}</span>
                <span>{{ point }}</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            class="post-insights__expand"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          >
            {{ expanded ? '收起解读' : '查看完整解读' }}
            <Icon :icon="expanded ? 'tabler:chevron-up' : 'tabler:chevron-down'" width="15" height="15" />
          </button>
        </div>

        <div v-if="expanded" class="post-insights__answer">
          <MarkdownContainer :markdown-content="data.answer" variant="chat" open-links-in-new-tab />
        </div>

        <div v-if="similarPosts.length" class="post-insights__related">
          <div class="post-insights__related-head">
            <span class="post-insights__eyebrow">相似与相关内容</span>
            <span>{{ similarPosts.length }} 篇</span>
          </div>
          <div class="post-insights__related-grid">
            <RouterLink
              v-for="reference in similarPosts"
              :key="reference.postID"
              :to="`/postdetail/${reference.postID}`"
              class="post-insights__related-link"
            >
              <span class="post-insights__related-icon">
                <Icon icon="tabler:arrow-up-right" width="15" height="15" />
              </span>
              <span class="post-insights__related-body">
                <b>{{ reference.title || '查看相关帖子' }}</b>
                <span v-if="reference.snippet">{{ reference.snippet }}</span>
              </span>
            </RouterLink>
          </div>
        </div>
      </div>

      <footer class="post-insights__foot">
        <span class="post-insights__cache">
          <Icon icon="tabler:database" width="12" height="12" />
          {{ cachedAt ? `已缓存 · ${cachedAt}` : '已保存解读' }}
        </span>
        <span class="post-insights__disclaimer">内容由 AI 生成，仅供参考</span>
      </footer>
    </template>
  </section>
</template>

<style scoped lang="scss">
.post-insights {
  --insight-accent: var(--nova-accent, #1a7cf8);
  --insight-tint: var(--nova-accent-tint, #edf4ff);
  --insight-surface: var(--color-card, var(--nova-surface, #fff));
  --insight-line: var(--color-border, var(--nova-line, #e3e8f0));
  box-sizing: border-box;
  width: 93.75%;
  max-width: 100%;
  margin: 14px auto 0;
  overflow: hidden;
  color: var(--color-text, var(--nova-ink, #171a21));
  background: var(--insight-surface);
  border: 1px solid var(--insight-line);
  border-radius: 18px;
  box-shadow: 0 1px 2px rgba(20, 30, 45, 0.02);
}

.post-insights__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 17px 18px 15px;
  background: linear-gradient(115deg, var(--insight-tint), transparent 72%);
  border-bottom: 1px solid var(--insight-line);
}

.post-insights__title {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.post-insights__mark {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  color: #fff;
  background: linear-gradient(145deg, var(--insight-accent), #58c8f8);
  border-radius: 12px;
  box-shadow: 0 7px 18px color-mix(in srgb, var(--insight-accent) 22%, transparent);
}

.post-insights__title h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 750;
  letter-spacing: -0.02em;
}

.post-insights__title p {
  margin: 3px 0 0;
  color: var(--color-text-muted, var(--nova-muted, #7b8494));
  font-size: 11px;
}

.post-insights__source {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 5px 9px;
  color: var(--insight-accent);
  font-size: 11px;
  font-weight: 650;
  background: var(--insight-tint);
  border: 1px solid color-mix(in srgb, var(--insight-accent) 14%, transparent);
  border-radius: 999px;
}

.post-insights__content {
  padding: 18px;
}

.post-insights__overview {
  display: grid;
  gap: 16px;
}

.post-insights__eyebrow {
  display: block;
  margin-bottom: 8px;
  color: var(--color-text-muted, var(--nova-muted, #7b8494));
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.1em;
}

.post-insights__summary p {
  margin: 0;
  font-size: 14px;
  line-height: 1.85;
}

.post-insights__points ul {
  display: grid;
  gap: 9px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.post-insights__points li {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  color: var(--color-text-secondary, var(--nova-ink-soft, #424956));
  font-size: 13px;
  line-height: 1.7;
}

.post-insights__point-index {
  display: grid;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  place-items: center;
  margin-top: 1px;
  color: var(--insight-accent);
  font-size: 10px;
  font-weight: 750;
  background: var(--insight-tint);
  border-radius: 6px;
}

.post-insights__expand {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 34px;
  padding: 0 12px;
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  color: var(--insight-accent);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--insight-line);
  border-radius: 9px;

  &:hover,
  &:focus-visible {
    background: var(--insight-tint);
    border-color: color-mix(in srgb, var(--insight-accent) 35%, var(--insight-line));
    outline: none;
  }
}

.post-insights__answer {
  padding: 14px;
  margin-top: 16px;
  background: var(--nova-surface-2, #f1f4f9);
  border: 1px solid var(--insight-line);
  border-radius: 12px;

  :deep(.markdown-body) {
    padding: 0;
    margin: 0;
    font-size: 13px;
    color: inherit;
    background: transparent;
  }
}

.post-insights__related {
  padding-top: 18px;
  margin-top: 18px;
  border-top: 1px solid var(--insight-line);
}

.post-insights__related-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;

  .post-insights__eyebrow {
    margin-bottom: 0;
  }
  > span:last-child {
    color: var(--color-text-muted, var(--nova-muted, #7b8494));
    font-size: 11px;
  }
}

.post-insights__related-grid {
  display: grid;
  gap: 8px;
}

.post-insights__related-link {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 11px 12px;
  color: inherit;
  background: var(--nova-surface-2, #f1f4f9);
  border: 1px solid transparent;
  border-radius: 11px;
  transition: 150ms ease;

  &:hover,
  &:focus-visible {
    background: var(--insight-tint);
    border-color: color-mix(in srgb, var(--insight-accent) 25%, transparent);
    outline: none;
  }
}

.post-insights__related-icon {
  display: grid;
  width: 25px;
  height: 25px;
  flex: 0 0 auto;
  place-items: center;
  color: var(--insight-accent);
  background: var(--insight-surface);
  border-radius: 7px;
}

.post-insights__related-body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;

  b {
    font-size: 12px;
    font-weight: 650;
    line-height: 1.55;
  }

  > span {
    display: -webkit-box;
    overflow: hidden;
    color: var(--color-text-muted, var(--nova-muted, #7b8494));
    font-size: 11px;
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
}

.post-insights__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 18px;
  background: var(--nova-surface-2, #f1f4f9);
  border-top: 1px solid var(--insight-line);
}

.post-insights__cache,
.post-insights__disclaimer {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-muted, var(--nova-muted, #7b8494));
  font-size: 10px;
}

.post-insights__cache {
  color: var(--nova-success, #0e9f6e);
}

.post-insights__state {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 18px;

  b {
    font-size: 13px;
  }
  p {
    margin: 4px 0 0;
    color: var(--color-text-muted, var(--nova-muted, #7b8494));
    font-size: 12px;
    line-height: 1.6;
  }
}

.post-insights__state-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  color: var(--insight-accent);
  background: var(--insight-tint);
  border-radius: 12px;
}

.post-insights__retry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  flex: 0 0 auto;
  padding: 0 10px;
  margin-left: auto;
  font: inherit;
  font-size: 12px;
  color: var(--insight-accent);
  cursor: pointer;
  background: var(--insight-surface);
  border: 1px solid var(--insight-line);
  border-radius: 9px;
}

.post-insights__skeleton {
  display: grid;
  gap: 12px;
  padding: 22px 18px;
}

.post-insights__skeleton-line {
  height: 12px;
  background: linear-gradient(
    90deg,
    var(--nova-surface-2, #f1f4f9),
    var(--insight-tint),
    var(--nova-surface-2, #f1f4f9)
  );
  background-size: 200% 100%;
  border-radius: 6px;
  animation: post-insights-shimmer 1.5s ease infinite;

  &--short {
    width: 30%;
  }
  &--medium {
    width: 65%;
  }
}

@keyframes post-insights-shimmer {
  to {
    background-position: -200% 0;
  }
}

@media (min-width: 680px) {
  .post-insights__head {
    padding: 20px 24px 17px;
  }
  .post-insights__content {
    padding: 22px 24px;
  }
  .post-insights__overview {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  }
  .post-insights__expand {
    grid-column: 1 / -1;
    justify-self: start;
  }
  .post-insights__related-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .post-insights__foot {
    padding-right: 24px;
    padding-left: 24px;
  }
}

@media (max-width: 420px) {
  .post-insights__head {
    align-items: flex-start;
  }
  .post-insights__title p {
    display: none;
  }
  .post-insights__source {
    padding: 4px 7px;
    font-size: 10px;
  }
  .post-insights__state {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .post-insights__state > div {
    flex: 1;
  }
  .post-insights__retry {
    margin-left: 50px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .post-insights__skeleton-line {
    animation: none;
  }
}
</style>
