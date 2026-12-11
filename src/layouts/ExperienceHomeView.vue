<script setup lang="ts">
import { computed } from 'vue'
import { useExperienceStore } from '@/store/experienceStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'
import HomeView from '@/views/HomeView.vue'
import NovaHomeView from '@/views/nova/NovaHomeView.vue'

const { userInfo } = useUserStore()
const experiences = useExperienceStore()
const features = useFeatureFlagStore()

const novaAllowed = computed(() =>
  features.isEnabled('nova.enabled')
  && !experiences.forceOld.value
  && (experiences.hasExperience('nova') || userInfo.email.trim().toLowerCase() === 'ssemarket@163.com'),
)
</script>

<template>
  <NovaHomeView v-if="novaAllowed" />
  <HomeView v-else />
</template>
