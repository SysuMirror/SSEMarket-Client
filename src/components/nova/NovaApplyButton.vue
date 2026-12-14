<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { applyFrontendNova, cancelFrontendNovaApplication, getMyFrontendApplication } from '@/api/frontendApplication'
import { showMsg } from '@/components/MessageBox'
import { SettingsRow } from '@/components/settings'

const status = ref<'none' | 'pending' | 'approved' | 'rejected'>('none')
const busy = ref(false)

async function load() {
  const application = await getMyFrontendApplication().catch(() => null)
  status.value = application?.status ?? 'none'
}

async function apply() {
  if (busy.value)
    return
  busy.value = true
  try {
    const application = await applyFrontendNova('')
    status.value = application?.status ?? 'pending'
    showMsg('申请已提交，等待管理员审核', 'success')
  }
  catch (error) {
    showMsg(error instanceof Error ? error.message : '申请提交失败', 'error')
  }
  finally {
    busy.value = false
  }
}

async function cancel() {
  if (busy.value)
    return
  busy.value = true
  try {
    await cancelFrontendNovaApplication()
    status.value = 'none'
    showMsg('已取消申请', 'success')
  }
  catch (error) {
    showMsg(error instanceof Error ? error.message : '取消失败', 'error')
  }
  finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <SettingsRow
    label="申请体验 Nova 新前端"
    :hint="status === 'pending' ? '申请审核中，通过后刷新即可进入新版' : status === 'approved' ? '已通过，刷新页面进入新版' : status === 'rejected' ? '申请未通过，可重新申请' : '新版正在灰度，提交后由管理员审核'"
    :clickable="status !== 'pending'"
    @click="status === 'pending' ? cancel() : apply()"
  />
</template>
