<script setup lang="ts">
import type { FrontendApplication } from '@/api/frontendApplication'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import {
  applyFrontendNova,
  cancelFrontendNovaApplication,
  getMyFrontendApplication,
} from '@/api/frontendApplication'
import { requestFunc } from '@/api/req'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const { isLogin } = useUserStore()
const application = ref<FrontendApplication | null>(null)
const granted = ref(false)
const loading = ref(false)
const submitting = ref(false)
const reason = ref('')

const statusText = computed(() => {
  if (granted.value)
    return '已获得 Nova 新前端资格'
  if (!application.value)
    return '尚未申请'
  if (application.value.status === 'pending')
    return '申请审核中'
  if (application.value.status === 'approved')
    return '申请已通过，刷新页面即可进入新版'
  return '申请未通过'
})

async function load() {
  if (!isLogin.value)
    return
  loading.value = true
  try {
    application.value = await getMyFrontendApplication()
    const res = await requestFunc('/auth/experiences', { method: 'GET', headers: {} }, true)
    if (res?.ok) {
      const payload = await res.json().catch(() => null)
      const keys = payload?.data?.experiences
      granted.value = Array.isArray(keys) && keys.includes('nova')
    }
  }
  catch (error) {
    console.error(error)
  }
  finally {
    loading.value = false
  }
}

async function submit() {
  if (submitting.value)
    return
  submitting.value = true
  try {
    application.value = await applyFrontendNova(reason.value.trim())
    reason.value = ''
    showMsg('申请已提交，等待管理员审核', 'success')
  }
  catch (error) {
    showMsg(error instanceof Error ? error.message : '申请提交失败', 'error')
  }
  finally {
    submitting.value = false
  }
}

async function cancel() {
  if (submitting.value)
    return
  submitting.value = true
  try {
    await cancelFrontendNovaApplication()
    application.value = null
    showMsg('已取消申请', 'success')
  }
  catch (error) {
    showMsg(error instanceof Error ? error.message : '取消失败', 'error')
  }
  finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <section v-if="isLogin" class="nova-application-card">
    <header class="nova-application-card__head">
      <span class="nova-application-card__icon">
        <Icon icon="tabler:rocket" width="18" height="18" />
      </span>
      <div>
        <h2>申请体验新版前端</h2>
        <p>Nova 新版正在灰度中。提交申请后由管理员审核，通过后刷新页面进入新版。</p>
      </div>
    </header>

    <p class="nova-application-card__status" :class="{ 'is-granted': granted }">
      {{ statusText }}
      <span v-if="application?.review_note"> · {{ application.review_note }}</span>
    </p>

    <template v-if="!granted && (!application || application.status === 'rejected')">
      <textarea
        v-model="reason"
        class="nova-application-card__reason"
        rows="2"
        maxlength="500"
        placeholder="简单说明想体验新版的原因（可选）"
      />
      <button type="button" class="nova-application-card__btn" :disabled="loading || submitting" @click="submit">
        {{ submitting ? '提交中…' : application?.status === 'rejected' ? '重新申请' : '提交申请' }}
      </button>
    </template>

    <button
      v-else-if="application?.status === 'pending'"
      type="button"
      class="nova-application-card__btn nova-application-card__btn--ghost"
      :disabled="submitting"
      @click="cancel"
    >
      取消申请
    </button>
    <p v-else-if="granted" class="nova-application-card__hint">
      如果仍停留在旧版，刷新页面即可由 nginx 切换到新版资源。
    </p>
  </section>
</template>

<style scoped>
.nova-application-card {
  width: 100%;
  max-width: 840px;
  margin: 0 auto 16px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-card);
}

.nova-application-card__head {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.nova-application-card__icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
}

.nova-application-card h2 {
  margin: 0 0 4px;
  font-size: 15px;
}

.nova-application-card p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.nova-application-card__status {
  margin-top: 12px !important;
  font-weight: 600;
  color: var(--color-text) !important;
}

.nova-application-card__status.is-granted {
  color: var(--color-success, #0e9f6e) !important;
}

.nova-application-card__reason {
  width: 100%;
  box-sizing: border-box;
  margin-top: 10px;
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-card);
  color: var(--color-text);
  font: inherit;
  font-size: 13px;
  resize: vertical;
}

.nova-application-card__btn {
  margin-top: 10px;
  padding: 7px 16px;
  border: 0;
  border-radius: 999px;
  background: var(--color-primary);
  color: var(--color-button);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.nova-application-card__btn--ghost {
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
}

.nova-application-card__hint {
  margin-top: 10px !important;
}
</style>
