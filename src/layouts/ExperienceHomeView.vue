<script setup lang="ts">
import { computed } from 'vue'
import { useNovaAccess } from '@/utils/novaAccess'
import HomeView from '@/views/HomeView.vue'
import NovaHomeView from '@/views/nova/NovaHomeView.vue'

const { allowed, experiences } = useNovaAccess()
const novaAllowed = computed(() => allowed.value && !experiences.forceOld.value)
</script>

<template>
  <NovaHomeView v-if="novaAllowed" />
  <HomeView v-else />
</template>
