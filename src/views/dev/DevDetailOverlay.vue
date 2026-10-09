<script setup lang="ts">
/** 本地弹层外壳预览（仅 dev 路由 /dev/detail/:id 注册）：无需登录即可查看详情弹层框架 */
import { onMounted, onUnmounted, provide, ref } from 'vue'
import PostDetailView from '@/views/PostDetailView.vue'

provide('isPC', ref(true))
onMounted(() => document.body.classList.add('dev-preview'))
onUnmounted(() => document.body.classList.remove('dev-preview'))
</script>

<template>
  <PostDetailView />
</template>
