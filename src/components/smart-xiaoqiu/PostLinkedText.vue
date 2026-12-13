<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{
  text: string
}>()

const router = useRouter()

interface Chunk { type: 'text' | 'link', value: string }

const parts = computed<Chunk[]>(() => {
  const s = props.text
  const re = /post:\/\/(\d+)/gi
  const chunks: Chunk[] = []
  let last = 0
  for (const m of s.matchAll(re)) {
    if (m.index !== undefined && m.index > last)
      chunks.push({ type: 'text', value: s.slice(last, m.index) })
    chunks.push({ type: 'link', value: m[1] })
    last = (m.index ?? 0) + m[0].length
  }
  if (last < s.length)
    chunks.push({ type: 'text', value: s.slice(last) })
  if (chunks.length === 0)
    chunks.push({ type: 'text', value: s })
  return chunks
})

function openPost(id: string) {
  router.push({ name: 'Postdetail', params: { id } })
}
</script>

<template>
  <span class="linked">
    <template v-for="(c, i) in parts" :key="i">
      <button
        v-if="c.type === 'link'"
        type="button"
        class="post-link"
        @click="openPost(c.value)"
      >
        帖子 #{{ c.value }}
      </button>
      <span v-else>{{ c.value }}</span>
    </template>
  </span>
</template>

<style scoped>
.linked {
  white-space: pre-wrap;
}

/* 帖子内链：主色浅底 pill，跟全站链接色 */
.post-link {
  display: inline;
  margin: 0 2px;
  padding: 0 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent);
  font: inherit;
  cursor: pointer;
  vertical-align: baseline;
  transition: background 0.15s ease;
}

.post-link:hover {
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  text-decoration: underline;
}
</style>
