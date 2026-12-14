<script setup lang="ts">
import type { AssistPostData } from '@/api/assist'
import { Icon } from '@iconify/vue'
import { computed, nextTick, ref, watch } from 'vue'
import { fetchAssistFollowup } from '@/api/assist'
import MarkdownContainer from '@/components/MarkdownContainer.vue'

const props = defineProps<{
  data: AssistPostData
  postId: number
}>()

// ---- 整卡折叠:默认仅展示头部 + 3 行摘要,展开后显示全文/引用/追问/反馈 ----
const expanded = ref(false)
const overflows = ref(false)
const bodyRef = ref<HTMLElement | null>(null)

function measure() {
  overflows.value = false
  nextTick(() => {
    requestAnimationFrame(() => {
      const el = bodyRef.value
      if (el)
        overflows.value = el.scrollHeight > el.clientHeight + 4
    })
  })
}

watch(() => props.data.answer, measure, { immediate: true })

// ---- 追加上下文 ----
const showFollowUp = ref(false)
const followUpQuestion = ref('')
const followUpLoading = ref(false)
const followUps = ref<Array<{ question: string, answer: string }>>([])
const followUpError = ref('')

// ---- 反馈:点赞/点踩已移除,如需恢复参考 git 历史 ----

// ---- 去重:LLM 回答已自带"相关帖子"清单时不重复渲染引用列表 ----
const answerHasRefList = computed(() => /相关帖子/.test(props.data.answer))

// ---- 来源标签 ----
const sourceLabel: Record<string, { icon: string, text: string }> = {
  local: { icon: 'tabler:database', text: '站内讨论' },
  web: { icon: 'tabler:world', text: '站外搜索' },
  mixed: { icon: 'tabler:layers-intersect', text: '综合来源' },
}
const srcInfo = sourceLabel[props.data.sources_type] || sourceLabel.local

async function handleFollowUp() {
  const q = followUpQuestion.value.trim()
  if (!q || followUpLoading.value)
    return
  followUpLoading.value = true
  followUpError.value = ''

  const history = followUps.value.flatMap(fu => [
    { role: 'user' as const, content: fu.question },
    { role: 'assistant' as const, content: fu.answer },
  ])

  const answer = await fetchAssistFollowup(props.postId, q, history)
  if (answer) {
    followUps.value.push({ question: q, answer })
    followUpQuestion.value = ''
  }
  else {
    followUpError.value = '追问失败，请稍后再试'
  }
  followUpLoading.value = false
}
</script>

<template>
  <section class="ai-card" aria-label="AI 智能应答">
    <!-- 头部:左「AI 分析」标识,右来源徽标,紧凑单行 -->
    <header class="ai-card__head">
      <span class="ai-card__badge">
        <Icon icon="tabler:sparkles" width="15" height="15" aria-hidden="true" />
        AI 分析
      </span>
      <span class="ai-card__source">
        <Icon :icon="srcInfo.icon" width="12" height="12" aria-hidden="true" />
        {{ srcInfo.text }}
      </span>
    </header>

    <!-- 正文:折叠时仅展示前 3 行,底部渐隐 -->
    <div ref="bodyRef" class="ai-card__body" :class="{ 'ai-card__body--clamped': !expanded }">
      <MarkdownContainer
        :markdown-content="data.answer"
        variant="chat"
        open-links-in-new-tab
      />
      <div v-if="!expanded" class="ai-card__fade" aria-hidden="true" />
    </div>

    <!-- 展开/收起:文本链接形态,右对齐紧跟正文;箭头随展开状态旋转 -->
    <div v-if="expanded || overflows" class="ai-card__actions">
      <button
        type="button"
        class="ai-card__toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : '展开全部' }}
        <span
          class="ai-card__toggle-chevron"
          :class="{ 'ai-card__toggle-chevron--open': expanded }"
          aria-hidden="true"
        >
          <Icon icon="tabler:chevron-down" width="14" height="14" />
        </span>
      </button>
    </div>

    <!-- 展开态:引用来源 -->
    <ul v-if="expanded && data.references.length > 0 && !answerHasRefList" class="ai-card__refs">
      <li v-for="(ref, i) in data.references" :key="ref.postID" class="ai-card__ref">
        <a
          :href="ref.url"
          target="_blank"
          rel="noopener noreferrer"
          class="ai-card__ref-link"
        >
          <span class="ai-card__ref-index">[{{ i + 1 }}]</span>
          <span class="ai-card__ref-title">{{ ref.title }}</span>
        </a>
      </li>
    </ul>

    <!-- 展开态:追问 -->
    <div v-if="expanded" class="ai-card__followups">
      <div v-for="(fu, i) in followUps" :key="i" class="ai-card__fu">
        <div class="ai-card__fu-q">
          <Icon icon="tabler:user" width="14" height="14" aria-hidden="true" />
          <span>{{ fu.question }}</span>
        </div>
        <div class="ai-card__fu-a">
          <Icon icon="tabler:sparkles" width="14" height="14" aria-hidden="true" />
          <MarkdownContainer :markdown-content="fu.answer" variant="chat" open-links-in-new-tab />
        </div>
      </div>

      <div v-if="showFollowUp" class="ai-card__compose">
        <textarea
          v-model="followUpQuestion"
          class="ai-card__input"
          placeholder="输入你的追问…"
          rows="2"
          @keydown.ctrl.enter="handleFollowUp"
        />
        <div class="ai-card__compose-actions">
          <span v-if="followUpError" class="ai-card__error">{{ followUpError }}</span>
          <button
            type="button"
            class="ai-card__send"
            :disabled="followUpLoading || !followUpQuestion.trim()"
            @click="handleFollowUp"
          >
            {{ followUpLoading ? '思考中…' : '发送' }}
          </button>
        </div>
      </div>

      <button
        v-if="!showFollowUp"
        type="button"
        class="ai-card__ghost-btn"
        @click="showFollowUp = true"
      >
        <Icon icon="tabler:message-circle" width="14" height="14" aria-hidden="true" />
        追问 AI
      </button>
    </div>

    <footer class="ai-card__foot">
      <!-- 点赞/点踩已移除(2026-09-08, 秋),恢复时参考 git 历史中的 handleFeedback/ai-card__fb -->
      <Icon icon="tabler:info-circle" width="12" height="12" aria-hidden="true" />
      <span>内容由 AI 生成，仅供参考</span>
    </footer>
  </section>
</template>

<style scoped lang="scss">
/* AI 留底卡：与弹层右栏其他区块（抽奖盒等）统一 —— 卡片底 + radius-lg + 1px 描边。
   内边距 16/18，纵向以「分隔线 + 12px 节奏」分区；宽度不写死，420px 弹层右栏与
   840px 详情主列 / 移动端全宽均流式自适应，暗色模式由 token 自动适配 */
.ai-card {
  margin: 12px 0 16px;
  overflow: hidden;
  padding: 16px 18px;
  font-size: 14px;
  color: var(--color-text);
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: none;
}

/* ---- 头部：左「AI 分析」标识 + 右来源徽标，紧凑单行 ---- */
.ai-card__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.ai-card__badge {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--accent);
}

.ai-card__source {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 2px 9px;
  font-size: 11px;
  font-weight: 500;
  color: var(--color-text-secondary);
  white-space: nowrap;
  background: var(--color-tag-bg);
  border-radius: var(--radius-full);
}

/* ---- 正文：markdown 渲染，行高 1.7；折叠时 3 行截断 + 底部渐隐 ---- */
.ai-card__body {
  position: relative;
  font-size: 14px;
  line-height: 1.7;

  :deep(.markdown-body) {
    padding: 0;
    margin: 0;
    font-size: 14px;
    color: var(--color-text);
    background: transparent;

    p {
      margin-bottom: 0.5em;
    }
    p:last-child {
      margin-bottom: 0;
    }
    code {
      font-size: 13px;
    }
    pre {
      background: var(--color-bg);
    }

    /* 正文条目：列表条目间距统一 8px，阅读节奏规整 */
    ol,
    ul {
      margin: 0.5em 0;
    }

    li + li {
      margin-top: 8px;
    }
    li > p {
      margin: 0;
    }
  }
}

/* ---- 「结论（先说要点）」小节强调：标题着主色、结论文本放 accent-soft 摘要框。
   LLM 输出的 markdown 形态不唯一，用 :has() 按三种常见写法识别；
   选择器未命中时保持普通排版，不影响内容阅读 ---- */
/* 标题着色：首段以加粗文本开头时的标题词（仅标题词着色加粗，正文不受影响） */
:deep(.markdown-body > p:first-child > strong:first-child) {
  font-weight: 600;
  color: var(--accent);
}

/* 形态一：首段为独立标题段（仅一段加粗文本），紧随其后的段落/列表即结论文本 */
:deep(.markdown-body > p:first-child:has(> strong:only-child)) {
  margin-bottom: 8px;
  font-size: 13px;
}

:deep(.markdown-body > p:first-child:has(> strong:only-child) + :is(p, ul, ol)) {
  padding: 10px 12px;
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  background: var(--accent-soft);
  border-radius: var(--radius-md);

  > p {
    margin: 0;
  }
  > p + p {
    margin-top: 6px;
  }
}

/* 形态二：标题与结论文本同段（加粗标题后换行接正文），整段放进摘要框 */
:deep(.markdown-body > p:first-child:has(> strong:first-child):has(> br)) {
  padding: 10px 12px;
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  background: var(--accent-soft);
  border-radius: var(--radius-md);
}

/* 形态三：首块为小标题（h1-h4），其后段落/列表为结论文本 */
:deep(.markdown-body > :is(h1, h2, h3, h4):first-child) {
  padding: 0;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  border-bottom: none; /* 覆盖 github-markdown-css 的小标题下边线 */
}

:deep(.markdown-body > :is(h1, h2, h3, h4):first-child + :is(p, ul, ol)) {
  padding: 10px 12px;
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  background: var(--accent-soft);
  border-radius: var(--radius-md);

  > p {
    margin: 0;
  }
  > p + p {
    margin-top: 6px;
  }
}

.ai-card__body--clamped {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

.ai-card__fade {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 28px;
  pointer-events: none;
  background: linear-gradient(transparent, var(--color-card));
}

/* ---- 展开/收起：文本链接形态，右对齐紧跟正文 ---- */
.ai-card__actions {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
  margin-top: 6px;
}

.ai-card__toggle {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  padding: 2px 0;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--accent);
  cursor: pointer;
  background: none;
  border: none;

  &:hover {
    color: var(--accent-hover);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

/* 折叠指示箭头：展开时旋转 180° 指向收起 */
.ai-card__toggle-chevron {
  display: inline-flex;
  align-items: center;
  transition: transform 0.2s ease;

  &--open {
    transform: rotate(180deg);
  }
}

/* ---- 引用来源：与追问/免责声明共用 1px 分隔线；来源标题完整换行，不再省略截断 ---- */
.ai-card__refs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 0 0;
  margin: 12px 0 0;
  list-style: none;
  border-top: 1px solid var(--color-hr);
}

.ai-card__ref-link {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  font-size: 13px;
  line-height: 1.6;
  color: var(--accent);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}

.ai-card__ref-index {
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.ai-card__ref-title {
  /* 窄栏下完整展示来源标题，过长时换行 */
  overflow-wrap: anywhere;
}

/* ---- 追问 ---- */
.ai-card__followups {
  padding: 10px 0 0;
  margin: 12px 0 0;
  border-top: 1px solid var(--color-hr);
}

.ai-card__fu {
  padding: 6px 10px;
  margin-bottom: 8px;
  background: var(--color-tag-bg);
  border-radius: var(--radius-md);
}

.ai-card__fu-q,
.ai-card__fu-a {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  font-size: 13px;
  line-height: 1.55;
}

.ai-card__fu-q {
  margin-bottom: 3px;
  font-weight: 500;

  :deep(svg) {
    flex-shrink: 0;
    margin-top: 3px;
    color: var(--color-text-muted);
  }
}

.ai-card__fu-a {
  color: var(--color-text-secondary);

  :deep(svg) {
    flex-shrink: 0;
    margin-top: 3px;
    color: var(--accent);
  }
}

.ai-card__compose {
  margin-top: 8px;
}

/* 输入框：标签底无边框，聚焦主色描边 */
.ai-card__input {
  box-sizing: border-box;
  width: 100%;
  min-height: 52px;
  padding: 8px 12px;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text);
  resize: vertical;
  background: var(--color-tag-bg);
  border: none;
  border-radius: var(--radius-md);

  &:focus {
    outline: none;
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.ai-card__compose-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
}

.ai-card__error {
  font-size: 12px;
  color: var(--color-error);
}

.ai-card__send {
  padding: 6px 18px;
  margin-left: auto;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-button);
  cursor: pointer;
  background: var(--color-primary);
  border: none;
  border-radius: var(--radius-full);

  &:hover:not(:disabled) {
    background: var(--accent-hover);
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.ai-card__ghost-btn {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 5px 13px;
  margin-top: 2px;
  font-family: inherit;
  font-size: 13px;
  color: var(--accent);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);

  &:hover {
    background: var(--accent-soft);
  }
}

/* ---- 底栏：免责声明独立一行 ---- */
.ai-card__foot {
  display: flex;
  gap: 4px;
  align-items: center;
  padding-top: 10px;
  margin-top: 12px;
  font-size: 11px;
  color: var(--color-text-muted);
  border-top: 1px solid var(--color-hr);
}
</style>
