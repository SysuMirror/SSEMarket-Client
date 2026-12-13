<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFeatureFlagStore } from '@/store/featureFlagStore'

const route = useRoute()
const router = useRouter()
const features = useFeatureFlagStore()
const avatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`

const hidden = computed(() =>
  !features.isEnabled('xiaoqiu.enabled')
  || route.path.startsWith('/admin')
  || route.path === '/smart-xiaoqiu',
)

function open() {
  void router.push('/smart-xiaoqiu')
}

onMounted(() => {
  void features.refresh()
})
</script>

<template>
  <button
    v-if="!hidden"
    class="xq-launcher"
    type="button"
    aria-label="打开小秋 AI 对话"
    @click="open"
  >
    <span class="xq-launcher__orb">
      <img :src="avatarUrl" alt="">
    </span>
    <span class="xq-launcher__text">
      <b>小秋</b>
      <span>随时问你</span>
    </span>
    <Icon icon="tabler:sparkles" width="14" height="14" />
  </button>
</template>
