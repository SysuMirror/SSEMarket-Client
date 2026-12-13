<script setup lang="ts">
import type { Ref } from 'vue'
import { Icon } from '@iconify/vue'
import { inject, ref } from 'vue'
import { useFrontendStyleStore } from '@/store/frontendStyleStore'

const { style, setStyle } = useFrontendStyleStore()
const isPC = inject<Ref<boolean>>('isPC', ref(false))
</script>

<template>
  <section v-if="isPC" class="frontend-style-picker">
    <header>
      <h3>前端风格</h3>
      <p>选择你喜欢的首页信息流风格，设置只影响当前账号。</p>
    </header>
    <div class="frontend-style-picker__options">
      <button
        type="button"
        class="frontend-style-option"
        :class="{ 'frontend-style-option--active': style === 'minimal' }"
        :aria-pressed="style === 'minimal'"
        @click="setStyle('minimal')"
      >
        <span class="frontend-style-option__preview frontend-style-option__preview--minimal">
          <i /><i /><i />
        </span>
        <span class="frontend-style-option__copy">
          <b>简约风</b>
          <small>单列时间线，安静阅读</small>
        </span>
        <Icon v-if="style === 'minimal'" icon="tabler:check" width="17" height="17" />
      </button>
      <button
        type="button"
        class="frontend-style-option"
        :class="{ 'frontend-style-option--active': style === 'redbook' }"
        :aria-pressed="style === 'redbook'"
        @click="setStyle('redbook')"
      >
        <span class="frontend-style-option__preview frontend-style-option__preview--redbook">
          <i /><i /><i /><i />
        </span>
        <span class="frontend-style-option__copy">
          <b>小红书风</b>
          <small>双列卡片，发现更多内容</small>
        </span>
        <Icon v-if="style === 'redbook'" icon="tabler:check" width="17" height="17" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.frontend-style-picker {
  margin: 0 0 18px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: transparent;
}

.frontend-style-picker header h3 {
  margin: 0 0 4px;
  color: var(--color-text);
  font-size: 14px;
}

.frontend-style-picker header p {
  margin: 0 0 14px;
  color: var(--color-text-muted);
  font-size: 11px;
  line-height: 1.6;
}

.frontend-style-picker__options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.frontend-style-option {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
  text-align: left;
}

.frontend-style-option--active {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.frontend-style-option__preview {
  display: grid;
  width: 54px;
  height: 42px;
  flex: 0 0 54px;
  align-content: start;
  grid-auto-rows: 4px;
  gap: 3px;
  padding: 5px;
  border: 1px solid var(--color-border-strong);
  border-radius: 7px;
  background: var(--color-bg);
}

.frontend-style-option__preview--minimal {
  grid-template-columns: 1fr;
}

.frontend-style-option__preview--redbook {
  grid-template-columns: repeat(2, 1fr);
  grid-auto-rows: 14px;
}

.frontend-style-option__preview i {
  display: block;
  border-radius: 2px;
  background: var(--color-border-strong);
}

.frontend-style-option__preview--minimal i:nth-child(1) {
  width: 70%;
  background: var(--accent);
}

.frontend-style-option__preview--minimal i:nth-child(2) {
  width: 92%;
}

.frontend-style-option__preview--minimal i:nth-child(3) {
  width: 54%;
}

.frontend-style-option__preview--redbook i:nth-child(1) {
  background: #dbeafe;
}
.frontend-style-option__preview--redbook i:nth-child(2) {
  background: #fce7f3;
}
.frontend-style-option__preview--redbook i:nth-child(3) {
  background: #fef3c7;
}
.frontend-style-option__preview--redbook i:nth-child(4) {
  background: #dcfce7;
}

.frontend-style-option__copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}

.frontend-style-option__copy b {
  font-size: 12px;
}

.frontend-style-option__copy small {
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 520px) {
  .frontend-style-picker__options {
    grid-template-columns: 1fr;
  }
}
</style>
