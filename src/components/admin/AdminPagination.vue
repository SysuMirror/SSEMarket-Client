<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  page: number
  size: number
  total: number
  disabled?: boolean
}>()
const emit = defineEmits<{
  change: [page: number]
}>()

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.size)))
const visiblePages = computed(() => {
  const start = Math.max(1, Math.min(props.page - 2, pageCount.value - 4))
  const end = Math.min(pageCount.value, start + 4)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
})
</script>

<template>
  <div class="admin-pagination">
    <span class="admin-pagination__summary">共 {{ total }} 条 · 第 {{ page }} / {{ pageCount }} 页</span>
    <div class="admin-pagination__buttons">
      <button
        type="button"
        class="admin-btn admin-btn--secondary admin-btn--sm"
        :disabled="disabled || page <= 1"
        @click="emit('change', page - 1)"
      >
        上一页
      </button>
      <button
        v-for="item in visiblePages"
        :key="item"
        type="button"
        class="admin-btn admin-btn--sm"
        :class="item === page ? 'admin-btn--primary' : 'admin-btn--secondary'"
        :disabled="disabled"
        @click="emit('change', item)"
      >
        {{ item }}
      </button>
      <button
        type="button"
        class="admin-btn admin-btn--secondary admin-btn--sm"
        :disabled="disabled || page >= pageCount"
        @click="emit('change', page + 1)"
      >
        下一页
      </button>
    </div>
  </div>
</template>
