<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import NovaLayout from '@/layouts/NovaLayout.vue'
import { useExperienceStore } from '@/store/experienceStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'

const { userInfo } = useUserStore()
const experiences = useExperienceStore()
const features = useFeatureFlagStore()
const settled = ref(false)

const novaAllowed = computed(() =>
  features.isEnabled('nova.enabled')
  && !experiences.forceOld.value
  && (experiences.hasExperience('nova') || userInfo.email.trim().toLowerCase() === 'ssemarket@163.com'),
)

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
    <span class="experience-loading__orb">S</span>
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
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 15px;
  background: linear-gradient(145deg, #1060f8, #38b0f8 58%, #58e0f8);
  box-shadow: 0 14px 34px rgba(26, 124, 248, 0.24);
  color: #fff;
  font-size: 20px;
  font-weight: 900;
}

:global(body.dark-mode) .experience-loading {
  background: #0e1116;
  color: #9aa5b5;
}
</style>
