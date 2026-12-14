<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    submitting?: boolean
    placeholder?: string
    rows?: number
    compact?: boolean
  }>(),
  {
    submitting: false,
    placeholder: '说点什么…',
    rows: 3,
    compact: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'send': []
}>()

const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')
const focused = ref(false)
const value = computed(() => props.modelValue)
const canSend = computed(
  () => value.value.trim().length > 0 && !props.submitting,
)

watch(
  () => props.modelValue,
  async () => {
    await nextTick()
    resize()
  },
)

function resize() {
  const el = textarea.value
  if (!el)
    return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, props.compact ? 120 : 180)}px`
}

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
  resize()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    if (canSend.value)
      emit('send')
  }
}

function send() {
  if (canSend.value)
    emit('send')
}
</script>

<template>
  <div
    class="comment-composer"
    :class="{ 'comment-composer--focused': focused }"
  >
    <textarea
      ref="textarea"
      :value="value"
      :rows="rows"
      :placeholder="placeholder"
      @input="onInput"
      @focus="focused = true"
      @blur="focused = false"
      @keydown="onKeydown"
    />
    <div class="comment-composer__foot">
      <span>Ctrl / ⌘ + Enter 发送</span>
      <button type="button" :disabled="!canSend" @click="send">
        {{ submitting ? "发送中…" : "发送" }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.comment-composer {
  overflow: hidden;
  border: 1px solid var(--color-border-strong);
  border-radius: 14px;
  background: var(--color-card);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.comment-composer--focused {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.comment-composer textarea {
  display: block;
  width: 100%;
  min-height: 72px;
  max-height: 180px;
  box-sizing: border-box;
  padding: 12px 14px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  resize: none;
}

.comment-composer textarea::placeholder {
  color: var(--color-text-muted);
}

.comment-composer__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px 8px 14px;
  border-top: 1px solid var(--color-hr);
}

.comment-composer__foot span {
  color: var(--color-text-muted);
  font-size: 11px;
}

.comment-composer__foot button {
  padding: 4px 2px;
  border: 0;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.comment-composer__foot button:hover {
  color: var(--color-text);
}

.comment-composer__foot button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
