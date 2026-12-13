<script setup lang="ts">
import { useFrontendStyleStore } from '@/store/frontendStyleStore'
import NovaHomeView from '@/views/nova/NovaHomeView.vue'
import RedbookHomeView from '@/views/nova/RedbookHomeView.vue'

defineOptions({ name: 'ExperienceHomeView' })

const { style } = useFrontendStyleStore()
</script>

<template>
  <RedbookHomeView v-if="style === 'redbook'" />
  <NovaHomeView v-else />
</template>
