<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { ref } from 'vue'
import { saveDigestPref } from '@/api/digestPref'
import type { DigestPrefData } from '@/api/digestPref'
import { showMsg } from '@/components/MessageBox'

const props = defineProps<{ data: DigestPrefData | null }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const saving = ref(false)
const mode = ref<'default' | 'prefer'>(props.data?.mode === 'prefer' ? 'prefer' : 'default')
const text = ref(props.data?.text || '')
const meta = ref({
  updated_at: props.data?.updated_at || '',
  updated_by: props.data?.updated_by || '',
})

async function onSave() {
  if (mode.value === 'prefer' && !text.value.trim()) {
    showMsg('倾向内容不能为空')
    return
  }
  saving.value = true
  const err = await saveDigestPref(mode.value, text.value.trim())
  saving.value = false
  if (err) {
    showMsg(err)
    return
  }
  showMsg('已保存，下一次日报生成（每日 09:15）生效')
  emit('close')
}
</script>

<template>
  <div class="dpref-mask" @click.self="emit('close')">
    <div class="dpref-box">
      <div class="dpref-head">
        <span>调整日报倾向</span>
        <button class="dpref-x" type="button" aria-label="关闭" @click="emit('close')">
          <Icon icon="tabler:x" width="16" height="16" aria-hidden="true" />
        </button>
      </div>
      <p v-if="meta.updated_by" class="dpref-meta">
        当前生效：最后由 {{ meta.updated_by }} 于 {{ meta.updated_at }} 修改
      </p>
      <p v-else class="dpref-meta">
        当前生效：默认模式（尚未设置过倾向）
      </p>
      <label class="dpref-opt">
        <input v-model="mode" type="radio" value="default">
        默认模式（按既有标准挑最高价值文章）
      </label>
      <label class="dpref-opt">
        <input v-model="mode" type="radio" value="prefer">
        倾向模式（优先考虑下方倾向内容）
      </label>
      <textarea
        v-model="text"
        :disabled="mode !== 'prefer'"
        maxlength="200"
        rows="5"
        placeholder="例：jev 相关内容优先"
      />
      <div class="dpref-counter">
        {{ text.length }}/200
      </div>
      <button class="dpref-save" type="button" :disabled="saving" @click="onSave">
        {{ saving ? '保存中…' : '保存' }}
      </button>
      <p class="dpref-hint">
        <Icon class="dpref-hint-icon" icon="tabler:info-circle" width="14" height="14" aria-hidden="true" />
        倾向只是加分项：倾向话题当天没有高质量文章时，日报仍会选其他最高价值的一篇。
      </p>
    </div>
  </div>
</template>

<style scoped>
/* 遮罩：半透明黑白遮罩，亮暗通用；
   z 需盖过沉浸详情页内的 fixed 顶/底条（z 1300），否则弹窗被两道横条压住 */
.dpref-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1450;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

/* 弹层：卡片底 + xl 圆角 + 浮层阴影 + 极淡描边 */
.dpref-box {
  background: var(--color-card);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  max-width: 460px;
  width: 100%;
  padding: 22px 24px;
  box-sizing: border-box;
  box-shadow: var(--shadow-float);
}

.dpref-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 17px;
  font-weight: 700;
  margin-bottom: 10px;
}

.dpref-x {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: 0;
  border-radius: var(--radius-full);
  cursor: pointer;
  color: var(--color-text-muted);
}

.dpref-x:hover {
  background: var(--color-hover);
  color: var(--color-text);
}

.dpref-meta {
  color: var(--color-text-muted);
  font-size: 12px;
  margin: 0 0 14px;
}

/* 单选项：卡片式描边行，选中转主色系 */
.dpref-opt {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 8px;
  padding: 10px 12px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  cursor: pointer;
  font-size: 14px;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}

.dpref-opt:hover {
  background: var(--color-hover);
}

.dpref-opt:has(input:checked) {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.dpref-opt input {
  accent-color: var(--accent);
  margin: 0;
  flex: 0 0 auto;
}

/* 输入框：标签底无边框，聚焦主色描边 */
textarea {
  width: 100%;
  box-sizing: border-box;
  margin-top: 12px;
  border: none;
  border-radius: var(--radius-md);
  padding: 12px;
  font-size: 14px;
  font-family: inherit;
  line-height: 1.6;
  resize: vertical;
  background: var(--color-tag-bg);
  color: var(--color-text);
}

textarea:focus {
  outline: none;
  background: var(--color-card);
  box-shadow: 0 0 0 1.5px var(--accent);
}

textarea:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* 移动端输入字号 ≥16px：iOS Safari 聚焦小于 16px 的输入框会强制放大整页 */
@media (max-width: 768px) {
  textarea {
    font-size: 16px;
  }
}

.dpref-counter {
  text-align: right;
  color: var(--color-text-muted);
  font-size: 12px;
  margin: 6px 0 16px;
}

/* 保存：实心主色胶囊 */
.dpref-save {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  padding: 8px 30px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  font-family: inherit;
  color: var(--color-button);
  background: var(--color-primary);
  border: 1px solid var(--accent);
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;
}

.dpref-save:hover:not(:disabled),
.dpref-save:focus-visible {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
  box-shadow: none;
}

.dpref-save:disabled {
  opacity: 0.55;
  cursor: default;
}

.dpref-hint {
  display: flex;
  gap: 5px;
  align-items: flex-start;
  color: var(--color-text-muted);
  font-size: 12px;
  line-height: 1.6;
  margin: 14px 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--color-hr);
}

.dpref-hint-icon {
  flex-shrink: 0;
  margin-top: 3px;
}
</style>
