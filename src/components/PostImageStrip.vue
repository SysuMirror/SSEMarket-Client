<script setup lang="ts">
import type { Post } from '@/types/post'
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ post: Post }>()
const images = ref<string[]>([])
const checking = ref(false)
let disposed = false

function extractUrls(post: Post) {
  const urls: string[] = []
  for (const raw of (post.Photos || '').split(/[,，]/)) {
    const url = raw.trim()
    if (/^https?:\/\//.test(url))
      urls.push(url)
  }
  const content = post.Content || ''
  for (const pattern of [/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/g, /\[[^\]]*\.(?:png|jpe?g|webp|gif)\]\((https?:\/\/[^)]+)\)/gi, /<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/gi]) {
    for (let match = pattern.exec(content); match; match = pattern.exec(content)) {
      const url = match[1].trim()
      if (!urls.includes(url))
        urls.push(url)
    }
  }
  return urls.slice(0, 3)
}

function preload(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (ok: boolean) => {
      if (settled)
        return
      settled = true
      if (timer)
        clearTimeout(timer)
      img.onload = null
      img.onerror = null
      resolve(ok ? url : null)
    }
    timer = setTimeout(() => finish(false), 8000)
    img.onload = () => finish(true)
    img.onerror = () => finish(false)
    img.src = url
  })
}

onMounted(async () => {
  const urls = extractUrls(props.post)
  if (!urls.length)
    return
  checking.value = true
  const loaded = await Promise.all(urls.map(preload))
  if (!disposed)
    images.value = loaded.filter((url): url is string => Boolean(url))
  checking.value = false
})

onBeforeUnmount(() => {
  disposed = true
})
</script>

<template>
  <div v-if="checking" class="post-image-strip post-image-strip--loading" aria-busy="true">
    <span /><span /><span />
  </div>
  <div v-else-if="images.length" class="post-image-strip">
    <img v-for="url in images" :key="url" :src="url" :alt="post.Title" loading="lazy">
  </div>
</template>

<style scoped>
.post-image-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 12px 0;
}

.post-image-strip img,
.post-image-strip--loading span {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
  background: var(--nova-surface-2, #f1f5f9);
}

.post-image-strip--loading span {
  background: linear-gradient(
    90deg,
    var(--nova-surface-2, #f1f5f9),
    var(--nova-surface-3, #e2e8f0),
    var(--nova-surface-2, #f1f5f9)
  );
  background-size: 200% 100%;
  animation: post-image-shimmer 1.4s infinite linear;
}

@keyframes post-image-shimmer {
  to {
    background-position: -200% 0;
  }
}
</style>
