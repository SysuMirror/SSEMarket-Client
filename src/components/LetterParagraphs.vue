<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text?: string | null }>()

const paragraphs = computed(() =>
  String(props.text ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .map(item => item.trim())
    .filter(Boolean),
)
</script>

<template>
  <div class="letter-paragraphs">
    <p v-for="(para, idx) in paragraphs" :key="idx">{{ para }}</p>
  </div>
</template>

<style scoped>
.letter-paragraphs {
  display: flex;
  flex-direction: column;
  gap: 0.7em;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.letter-paragraphs p {
  margin: 0;
}
</style>
