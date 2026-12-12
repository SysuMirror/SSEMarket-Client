<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import NovaLayout from '@/layouts/NovaLayout.vue'
import { useNovaAccess } from '@/utils/novaAccess'

const { allowed, experiences, features } = useNovaAccess()
const brandLogoUrl = `${import.meta.env.BASE_URL}android-chrome-512x512.png`
const settled = ref(false)

const novaAllowed = computed(() => allowed.value && !experiences.forceOld.value)

onMounted(async () => {
  await Promise.race([
    Promise.all([features.refresh(), experiences.refresh()]),
    new Promise(resolve => setTimeout(resolve, 2500)),
  ])
  settled.value = true
})
</script>

<template>
  <div v-if="!settled" class="experience-loading">
    <img class="experience-loading__orb" :src="brandLogoUrl" alt="软工集市">
    <p>正在准备你的集市体验…</p>
  </div>
  <component :is="novaAllowed ? NovaLayout : DefaultLayout" v-else />
</template>

<style scoped>
.experience-loading {
  display: grid;
  min-height: 100vh;
  min-height: 100dvh;
  place-items: center;
  align-content: center;
  gap: 14px;
  background: #f7f8fb;
  color: #6b7280;
  font-size: 12px;
}

.experience-loading__orb {
  display: block;
  width: 52px;
  height: 52px;
  object-fit: contain;
}

:global(body.dark-mode) .experience-loading {
  background: #0e1116;
  color: #9aa5b5;
}
</style>
