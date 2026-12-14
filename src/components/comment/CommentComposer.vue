<script setup lang="ts">
import { computed } from 'vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    submitting?: boolean
    placeholder?: string
    compact?: boolean
  }>(),
  {
    submitting: false,
    placeholder: '说点什么…',
    compact: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'send': []
}>()

const value = computed(() => props.modelValue)

function send() {
  if (!props.submitting && value.value.trim())
    emit('send')
}
</script>

<template>
  <div class="comment-composer">
    <MarkdownEditor
      :model-value="value"
      :placeholder="placeholder"
      :submit-busy="submitting"
      compact
      @update:model-value="emit('update:modelValue', $event)"
      @send="send"
    />
  </div>
</template>

<style scoped>
.comment-composer {
  width: 100%;
  min-width: 0;
}
</style>
