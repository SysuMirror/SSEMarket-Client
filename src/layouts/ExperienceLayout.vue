<script setup lang="ts">
import NovaLayout from '@/layouts/NovaLayout.vue'
</script>

<template>
  <NovaLayout />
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
