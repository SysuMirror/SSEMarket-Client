<script setup lang="ts">
import type { Ref } from 'vue'
import type { AllInfo } from '@/api/info/getInfo'
import { inject, onMounted, ref } from 'vue'
import { getSelfAllInfo, isEmailNotificationBlocked, normalizeAllInfo } from '@/api/info/getInfo'
import { updateEmailPush } from '@/api/info/updateInfo'
import { showMsg } from '@/components/MessageBox'
import NovaApplyButton from '@/components/nova/NovaApplyButton.vue'
import { SettingsGroup, SettingsSubpage, SettingsToggle } from '@/components/settings'
import { usePWA } from '@/composables/usePWA'
import { useUserStore } from '@/store/userStore'

const isPC = inject('isPC', ref(false)) as Ref<boolean>
const { userInfo } = useUserStore()
const { pwaExperienceEnabled } = usePWA()

const allInfo = ref<AllInfo>({
  avatarURL: '',
  ban: '',
  email: '',
  emailpush: false,
  intro: '',
  name: '',
  phone: '',
  punishnum: 0,
  score: 0,
  customTitle: '',
  userID: 0,
  hideProfilePosts: false,
})

const isPushDisabled = ref(false)

async function reloadSettingsFromServer() {
  if (userInfo.userID <= 0)
    return
  const info = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
  allInfo.value = info
  isPushDisabled.value = isEmailNotificationBlocked(
    info.emailNotificationBlocked ?? info.emailpush,
  )
}

async function togglePush() {
  try {
    await updateEmailPush(allInfo.value.userID)
    await reloadSettingsFromServer()
    showMsg(
      isPushDisabled.value
        ? '已禁用邮箱推送，将不再接收系统邮件'
        : '已允许邮箱推送，将恢复接收系统邮件',
    )
  }
  catch (e) {
    console.error(e)
    showMsg('失败了')
  }
}

function togglePWAExperience() {
  pwaExperienceEnabled.value = !pwaExperienceEnabled.value
  showMsg(`电脑端样式新体验已${pwaExperienceEnabled.value ? '启用' : '关闭'}`)
}

onMounted(() => {
  void reloadSettingsFromServer()
})
</script>

<template>
  <SettingsSubpage title="通用">
    <SettingsGroup title="通用">
      <SettingsToggle
        :model-value="isPushDisabled"
        title="禁用邮箱推送"
        hint="开启后将不再接收系统邮件"
        @update:model-value="togglePush"
      />
      <SettingsToggle
        v-if="isPC"
        :model-value="pwaExperienceEnabled"
        title="电脑端样式新体验"
        hint="实验性 PWA 布局"
        @update:model-value="togglePWAExperience"
      />
    </SettingsGroup>

    <SettingsGroup title="体验设置">
      <NovaApplyButton />
    </SettingsGroup>
  </SettingsSubpage>
</template>
