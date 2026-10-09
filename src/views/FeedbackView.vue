<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { feedback } from '@/api/feedback/feedback'
import { showMsg } from '@/components/MessageBox'
import { debounceAsync } from '@/utils/debounced'

const feedbackContent = useTemplateRef<HTMLTextAreaElement>('feedbackContent')

// 这是防抖
const submitFeedbackDebounced = debounceAsync(submitFeedback)

async function submitFeedback() {
  const el = feedbackContent.value
  if (!el)
    return
  // 去除空格
  el.value = el.value.trim()
  if (el.value) {
    const res = await feedback(el.value, '')
    showMsg(res.msg)
  }
  else {
    showMsg('请输入反馈内容')
  }
}
</script>

<template>
  <div class="feedback-page">
    <header class="feedback-page__head">
      <h1 class="feedback-page__title">
        反馈
      </h1>
      <p class="feedback-page__desc">
        请在下方输入您的反馈信息
      </p>
    </header>
    <div class="feedback-page__card">
      <textarea
        ref="feedbackContent"
        class="feedback-page__textarea"
        placeholder="请在此输入反馈..."
      />
      <div class="feedback-page__actions">
        <button
          type="button"
          class="feedback-page__submit"
          @click="submitFeedbackDebounced"
        >
          提交
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.feedback-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 4px 2px 24px;
  box-sizing: border-box;
  color: var(--color-text);
}

.feedback-page__head {
  margin-bottom: 12px;
}

.feedback-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.feedback-page__desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--color-text-secondary);
}

/* 通用内容卡：卡底 + 1px 边框 + 大圆角 */
.feedback-page__card {
  padding: 16px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

/* 输入框：浅灰底无边框，聚焦亮起主色描边 */
.feedback-page__textarea {
  display: block;
  width: 100%;
  min-height: 180px;
  padding: 12px;
  font-size: 14px;
  line-height: 1.6;
  font-family: inherit;
  color: var(--color-text);
  background: var(--color-tag-bg);
  border: none;
  border-radius: var(--radius-md);
  box-sizing: border-box;
  resize: vertical;
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    outline: none;
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.feedback-page__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.feedback-page__submit {
  min-height: 36px;
  margin: 0;
  padding: 0 22px;
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  color: var(--color-button);
  background: var(--accent);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    background 0.15s ease,
    transform 0.1s ease;

  &:hover {
    background: var(--accent-hover);
    color: var(--color-button);
  }

  &:active {
    transform: scale(0.97);
  }
}
</style>
