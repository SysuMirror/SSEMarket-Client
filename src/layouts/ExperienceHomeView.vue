<script setup lang="ts">
import { computed } from 'vue'
import { useFrontendStyleStore } from '@/store/frontendStyleStore'
import { useNovaAccess } from '@/utils/novaAccess'
import HomeView from '@/views/HomeView.vue'
import NovaHomeView from '@/views/nova/NovaHomeView.vue'
import RedbookHomeView from '@/views/nova/RedbookHomeView.vue'

const { allowed, experiences } = useNovaAccess()
const { style } = useFrontendStyleStore()
const novaAllowed = computed(() => allowed.value && !experiences.forceOld.value)
</script>

<template>
  <RedbookHomeView v-if="novaAllowed && style === 'redbook'" />
  <NovaHomeView v-else-if="novaAllowed" />
  <HomeView v-else />
</template>
