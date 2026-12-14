<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed } from 'vue'

/** 单个步骤圆点的状态 */
type StepState = 'done' | 'active' | 'todo'

const props = withDefaults(
  defineProps<{
    /** 当前所在步骤（从 1 开始计数） */
    current: number
    /** 总步数，默认 3 */
    total?: number
    /** 各步骤标签文案（按顺序，如 ['验证', '输入', '完成']） */
    labels: string[]
  }>(),
  { total: 3 },
)

/** 要渲染的步骤数量 */
const count = computed(() => Math.max(props.total, 1))

/** 第 index（从 0 开始）个圆点的状态：已完成 / 当前 / 未到达 */
function stepState(index: number): StepState {
  const step = index + 1
  if (step < props.current)
    return 'done'
  if (step === props.current)
    return 'active'
  return 'todo'
}

/** 第 index（从 0 开始）个步骤的标签：优先取 labels，缺省回退为序号 */
function stepLabel(index: number): string {
  return props.labels[index] ?? String(index + 1)
}
</script>

<template>
  <!-- 纯展示组件：水平居中一行，数字圆 + 下方标签 + 圆间连接线，不承载任何业务 -->
  <div class="auth-steps" role="group" aria-label="步骤进度">
    <template v-for="index in count" :key="index">
      <div class="auth-steps__item">
        <span
          class="auth-steps__dot"
          :class="`auth-steps__dot--${stepState(index - 1)}`"
          :aria-current="stepState(index - 1) === 'active' ? 'step' : undefined"
        >
          <!-- 已完成步骤显示对勾，当前 / 未到达显示序号 -->
          <Icon
            v-if="stepState(index - 1) === 'done'"
            icon="tabler:check"
            width="16"
            height="16"
            aria-hidden="true"
          />
          <template v-else>{{ index }}</template>
        </span>
        <span
          class="auth-steps__label"
          :class="{ 'auth-steps__label--reached': stepState(index - 1) !== 'todo' }"
        >
          {{ stepLabel(index - 1) }}
        </span>
      </div>
      <!-- 圆间连接线：已走过段转主色 -->
      <span
        v-if="index < count"
        class="auth-steps__line"
        :class="{ 'auth-steps__line--done': index < current }"
        aria-hidden="true"
      />
    </template>
  </div>
</template>

<style scoped lang="scss">
.auth-steps {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  width: 100%;
  max-width: 17.5rem;
  margin: 0 auto;
}

.auth-steps__item {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
}

/* 数字圆：32px，状态仅切换底色与字色（token 随明暗模式自动适配） */
.auth-steps__dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

/* 已完成 / 当前：主色底白字 */
.auth-steps__dot--done,
.auth-steps__dot--active {
  background: var(--color-primary);
  color: var(--color-button);
}

/* 未到达：标签底灰 + 弱化字 */
.auth-steps__dot--todo {
  background: var(--color-tag-bg);
  color: var(--color-text-muted);
}

/* 圆下方 12px 标签：未到达弱化，已到达转正文色 */
.auth-steps__label {
  font-size: 12px;
  line-height: 1;
  color: var(--color-text-muted);
  transition: color 0.15s ease;
}

.auth-steps__label--reached {
  color: var(--color-text);
}

/* 圆间连接线：2px，垂直对齐圆心（圆半径 16 - 线半高 1 = 15px） */
.auth-steps__line {
  flex: 1;
  min-width: 20px;
  height: 2px;
  margin: 15px 8px 0;
  border-radius: var(--radius-full);
  background: var(--color-border);
  transition: background 0.15s ease;
}

.auth-steps__line--done {
  background: var(--color-primary);
}
</style>
