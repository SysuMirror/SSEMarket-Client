<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { useExperienceStore } from '@/store/experienceStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'

const { isLogin, userInfo } = useUserStore()
const experiences = useExperienceStore()
const features = useFeatureFlagStore()
const dismissed = ref(false)

const visible = computed(() =>
  isLogin.value
  && experiences.forceOld.value
  && !dismissed.value
  && features.isEnabled('nova.enabled')
  && (experiences.hasExperience('nova') || userInfo.email.trim().toLowerCase() === 'ssemarket@163.com'),
)

onMounted(async () => {
  try {
    dismissed.value = sessionStorage.getItem('nova-invite-dismissed') === '1'
  }
  catch {
    // ignore storage errors
  }
  await Promise.all([experiences.refresh(), features.refresh()])
})

function dismiss() {
  dismissed.value = true
  try {
    sessionStorage.setItem('nova-invite-dismissed', '1')
  }
  catch {
    // ignore storage errors
  }
}
</script>

<template>
  <div v-if="visible" class="nova-invite">
    <span class="nova-invite__icon"><Icon icon="tabler:sparkles" width="17" height="17" /></span>
    <div class="nova-invite__text">
      <b>正在预览旧版</b>
      <span>你的账号已获得 Nova 新版体验资格。</span>
    </div>
    <button class="nova-invite__cta" type="button" style="border:0;cursor:pointer" @click="experiences.useNovaExperience()">
      返回 Nova
    </button>
    <button class="nova-invite__close" type="button" aria-label="关闭新版提示" @click="dismiss">
      <Icon icon="tabler:x" width="15" height="15" />
    </button>
  </div>
</template>

<style scoped>
.nova-invite {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 14px;
  padding: 11px 12px;
  border: 1px solid rgba(26, 124, 248, 0.2);
  border-radius: 14px;
  background: linear-gradient(110deg, #edf4ff, #fff);
  color: #171a21;
  font-size: 12px;
}

.nova-invite__icon {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border-radius: 10px;
  background: #1a7cf8;
  color: #fff;
}

.nova-invite__text {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.nova-invite__text b {
  font-size: 12px;
}

.nova-invite__text span {
  color: #6b7280;
  font-size: 10px;
}

.nova-invite__cta {
  flex: 0 0 auto;
  padding: 7px 11px;
  border-radius: 9px;
  background: #171a21;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  text-decoration: none;
}

.nova-invite__close {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
}

:global(body.dark-mode) .nova-invite {
  border-color: rgba(61, 155, 255, 0.24);
  background: linear-gradient(110deg, rgba(61, 155, 255, 0.14), #161b23);
  color: #eef2f7;
}

:global(body.dark-mode) .nova-invite__text span,
:global(body.dark-mode) .nova-invite__close {
  color: #9aa5b5;
}

:global(body.dark-mode) .nova-invite__cta {
  background: #3d9bff;
  color: #06182b;
}
</style>
