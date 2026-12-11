<script setup lang="ts">
defineProps<{
  title?: string
  description?: string
}>()
</script>

<template>
  <div class="admin-empty">
    <div class="admin-empty__mark" aria-hidden="true">
      —
    </div>
    <strong>{{ title || '暂无数据' }}</strong>
    <p v-if="description">
      {{ description }}
    </p>
    <slot />
  </div>
</template>
