<script setup lang="ts">
import type { FrontendNovaEligibility } from '@/api/frontendApplication'
import { onMounted, ref } from 'vue'
import { applyFrontendNova, cancelFrontendNovaApplication, getFrontendNovaEligibility } from '@/api/frontendApplication'
import { showMsg } from '@/components/MessageBox'
import { SettingsRow } from '@/components/settings'
import { switchFrontendPackage } from '@/utils/frontendPackage'

const eligibility = ref<FrontendNovaEligibility | null>(null)
const status = ref<'none' | 'pending' | 'approved' | 'rejected'>('none')
const busy = ref(false)

async function load() {
  eligibility.value = await getFrontendNovaEligibility().catch(() => null)
  status.value = eligibility.value?.application?.status ?? 'none'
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
    v-if="eligibility?.eligible"
    label="前往 Nova 新前端"
    hint="你已有 Nova 体验资格，点击切换到新版集市"
    clickable
    @click="switchFrontendPackage('nova')"
  />
  <SettingsRow
    v-else
    label="申请体验 Nova 新前端"
    :hint="status === 'pending' ? '申请审核中，通过后这里会显示前往新版' : status === 'approved' ? '已通过，点击进入新版' : status === 'rejected' ? '申请未通过，可重新申请' : '新版正在灰度，提交后由管理员审核'"
    :clickable="status !== 'pending'"
    @click="status === 'pending' ? cancel() : status === 'approved' ? switchFrontendPackage('nova') : apply()"
  />
</template>
