<script setup lang="ts">
import type { TimelineImage, TimelineItem, TimelinePostDraft } from '@/composables/useOpsAgentStream'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import MarkdownContainer from '@/components/MarkdownContainer.vue'
import { showMsg } from '@/components/MessageBox'
import PostDraftCard from '@/components/smart-xiaoqiu/PostDraftCard.vue'

const props = defineProps<{
  items: TimelineItem[]
  ratings: Record<string, 1 | -1>
  streaming: boolean
  elapsed: number
}>()

const emit = defineEmits<{
  (e: 'feedback', runId: string, rating: 1 | -1): void
  (e: 'draftUpdate', item: TimelinePostDraft): void
  (e: 'imageAction', action: 'redo' | 'tweak', item: TimelineImage): void
  (e: 'speak', text: string): void
}>()

const avatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

function isAssistant(item: TimelineItem) {
  return item.kind === 'assistant'
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    showMsg('已复制')
  }
  catch {
    showMsg('复制失败，请长按文字复制')
  }
}

function statusText(item: TimelineImage) {
  if (item.status === 'done')
    return item.seed ? `生成完成 · seed ${item.seed}` : '生成完成'
  if (item.status === 'failed')
    return item.error || '生成失败'
  if (item.status === 'progress')
    return `正在生成 ${item.percent}%`
  return '正在生成…'
}

function stepTitle(item: Extract<TimelineItem, { kind: 'step' }>) {
  return item.label.replace(/^【|】$/g, '') || '小秋正在处理'
}

const visibleItems = computed(() => props.items.filter(item => item.kind !== 'meta'))
</script>

<template>
  <div class="xq-message-list">
    <template v-for="item in visibleItems" :key="item.id">
      <article v-if="item.kind === 'user'" class="xq-message xq-message--user">
        <div class="xq-message__body">
          <div class="xq-message__bubble">
            {{ item.text }}
          </div>
          <time class="xq-message__time">{{ item.time }}</time>
        </div>
      </article>

      <article v-else-if="isAssistant(item)" class="xq-message xq-message--assistant">
        <span class="xq-avatar xq-avatar--sm">
          <img :src="avatarUrl" alt="小秋">
        </span>
        <div class="xq-message__body">
          <div class="xq-assistant-head">
            <b>小秋</b>
            <span>{{ item.status === 'streaming' ? '正在回复' : item.time }}</span>
          </div>

          <details v-if="item.reasoning" class="xq-step">
            <summary class="xq-step__head">
              <Icon icon="tabler:brain" width="15" height="15" />
              <span>思考过程</span>
            </summary>
            <div class="xq-step__body">
              {{ item.reasoning }}
            </div>
          </details>

          <div v-if="item.text" class="xq-markdown">
            <MarkdownContainer :markdown-content="item.text" variant="chat" open-links-in-new-tab />
          </div>
          <div v-else-if="item.status === 'streaming'" class="xq-thinking">
            <span class="xq-thinking__dots"><i /><i /><i /></span>
            {{ elapsed > 8 ? `正在思考与整理回复 · ${elapsed}s` : '正在思考…' }}
          </div>
          <div v-else-if="item.status === 'error'" class="xq-error">
            这条回复没有完成，请重试。
          </div>

          <div v-if="item.sources?.length" class="xq-step">
            <div class="xq-step__head">
              <Icon icon="tabler:world" width="15" height="15" />
              <span>参考来源</span>
            </div>
            <div class="xq-step__body">
              <a
                v-for="source in item.sources"
                :key="source.url"
                :href="source.url"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ source.title || source.url }}
              </a>
            </div>
          </div>

          <div v-if="item.status === 'done' && item.text" class="xq-message__actions">
            <button class="xq-icon-btn" type="button" aria-label="朗读回复" @click="emit('speak', item.text)">
              <Icon icon="tabler:volume" width="15" height="15" />
            </button>
            <button class="xq-icon-btn" type="button" aria-label="复制回复" @click="copyText(item.text)">
              <Icon icon="tabler:copy" width="15" height="15" />
            </button>
            <button
              v-if="item.runId"
              class="xq-icon-btn"
              :class="{ 'xq-icon-btn--on': ratings[item.runId] === 1 }"
              type="button"
              aria-label="有帮助"
              @click="emit('feedback', item.runId!, 1)"
            >
              <Icon icon="tabler:thumb-up" width="15" height="15" />
            </button>
            <button
              v-if="item.runId"
              class="xq-icon-btn"
              :class="{ 'xq-icon-btn--on': ratings[item.runId] === -1 }"
              type="button"
              aria-label="需改进"
              @click="emit('feedback', item.runId!, -1)"
            >
              <Icon icon="tabler:thumb-down" width="15" height="15" />
            </button>
          </div>
        </div>
      </article>

      <article v-else-if="item.kind === 'step'" :key="item.id" class="xq-message xq-message--assistant">
        <span class="xq-avatar xq-avatar--sm">
          <Icon icon="tabler:tool" width="15" height="15" />
        </span>
        <div class="xq-message__body">
          <details class="xq-step" :open="item.status === 'streaming' && !item.collapsed">
            <summary class="xq-step__head">
              <Icon :icon="item.status === 'streaming' ? 'tabler:loader' : 'tabler:check'" width="15" height="15" />
              <span>{{ stepTitle(item) }}</span>
            </summary>
            <div v-if="item.text" class="xq-step__body">
              {{ item.text }}
            </div>
          </details>
        </div>
      </article>

      <article v-else-if="item.kind === 'image'" :key="item.id" class="xq-message xq-message--assistant">
        <span class="xq-avatar xq-avatar--sm">
          <Icon icon="tabler:photo" width="15" height="15" />
        </span>
        <div class="xq-message__body">
          <div class="xq-image-card">
            <img v-if="item.url" :src="item.url" :alt="item.prompt || '小秋生成的图片'">
            <div v-else class="xq-image-card__placeholder">
              {{ item.status === 'failed' ? item.error || '生成失败' : statusText(item) }}
            </div>
            <div v-if="item.url" class="xq-image-card__meta">
              <span>{{ statusText(item) }}</span>
              <span style="display:flex;gap:4px">
                <button class="xq-icon-btn" type="button" aria-label="重新生成" @click="emit('imageAction', 'redo', item)">
                  <Icon icon="tabler:refresh" width="14" height="14" />
                </button>
                <button class="xq-icon-btn" type="button" aria-label="继续修改" @click="emit('imageAction', 'tweak', item)">
                  <Icon icon="tabler:edit" width="14" height="14" />
                </button>
              </span>
            </div>
          </div>
        </div>
      </article>

      <article v-else-if="item.kind === 'post_draft'" :key="item.id" class="xq-message xq-message--assistant">
        <span class="xq-avatar xq-avatar--sm">
          <Icon icon="tabler:file-text" width="15" height="15" />
        </span>
        <div class="xq-message__body">
          <PostDraftCard :item="item" @update="emit('draftUpdate', $event)" />
        </div>
      </article>
    </template>
  </div>
</template>
