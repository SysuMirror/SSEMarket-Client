<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useNovaAccess } from '@/utils/novaAccess'
import LegacySmartXiaoQiuView from '@/views/LegacySmartXiaoQiuView.vue'
import XiaoqiuV2View from '@/views/xiaoqiu/XiaoqiuV2View.vue'

const { allowed, experiences, features } = useNovaAccess()
const settled = ref(false)
const useV2 = computed(() => allowed.value && !experiences.forceOld.value)

onMounted(async () => {
  await Promise.race([
    Promise.all([features.refresh(), experiences.refresh()]),
    new Promise(resolve => setTimeout(resolve, 2500)),
  ])
  settled.value = true
})
</script>

<template>
  <div v-if="!settled" style="display:grid;min-height:100dvh;place-items:center;background:#f7f8fb;color:#6b7280;font-size:12px">
    正在准备小秋…
  </div>
  <XiaoqiuV2View v-else-if="useV2" />
  <DefaultLayout v-else>
    <LegacySmartXiaoQiuView />
  </DefaultLayout>
</template>
