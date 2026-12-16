<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ssoBindStart, ssoStatus, ssoUnbind } from '@/api/sso/sso'
import { showMsg } from '@/components/MessageBox'
import { SettingsGroup, SettingsInput, SettingsSubpage } from '@/components/settings'

const ssoBound = ref(false)
const ssoBoundUsername = ref('')
const ssoBoundAt = ref('')
const ssoUnbindPassword = ref('')
const ssoBusy = ref(false)

async function loadSsoStatus() {
  const status = await ssoStatus()
  if (!status) {
    ssoBound.value = false
    ssoBoundUsername.value = ''
    ssoBoundAt.value = ''
    return
  }
  ssoBound.value = !!status.bound
  ssoBoundUsername.value = status.sso_username ?? ''
  ssoBoundAt.value = status.bound_at ?? ''
}

async function startSsoBind() {
  if (ssoBusy.value)
    return
  ssoBusy.value = true
  try {
    const url = await ssoBindStart()
    if (!url) {
      showMsg('SSO 服务暂不可用')
      return
    }
    window.location.href = url
  }
  finally {
    ssoBusy.value = false
  }
}

async function confirmUnbindSso() {
  if (ssoBusy.value)
    return
  const password = ssoUnbindPassword.value.trim()
  if (!password) {
    showMsg('请输入登录密码以确认解绑')
    return
  }
  ssoBusy.value = true
  try {
    const ok = await ssoUnbind(password)
    if (!ok) {
      showMsg('密码错误或解绑失败')
      return
    }
    ssoUnbindPassword.value = ''
    await loadSsoStatus()
    showMsg('已解绑 SSO')
  }
  finally {
    ssoBusy.value = false
  }
}

onMounted(() => {
  void loadSsoStatus()
})
</script>

<template>
  <SettingsSubpage title="UniSSO 绑定">
    <SettingsGroup title="UniSSO 绑定">
      <div class="settings-panel">
        <template v-if="ssoBound">
          <p class="settings-hint">
            当前绑定 SSO：{{ ssoBoundUsername || '未知' }}
            <span v-if="ssoBoundAt" class="me-sso__meta">
              绑定于 {{ ssoBoundAt }}
            </span>
          </p>
          <SettingsInput
            v-model="ssoUnbindPassword"
            label="登录密码"
            type="password"
            placeholder="输入登录密码以确认解绑"
            autocomplete="current-password"
          />
          <button
            type="button"
            class="settings-form-btn settings-form-btn--primary"
            :disabled="ssoBusy"
            @click="confirmUnbindSso"
          >
            解绑 SSO
          </button>
        </template>
        <template v-else>
          <p class="settings-hint">
            绑定后可使用 UniSSO 账号直接登录集市。点击下方按钮将跳转至 UniSSO 完成授权。
          </p>
          <button
            type="button"
            class="settings-form-btn settings-form-btn--primary"
            :disabled="ssoBusy"
            @click="startSsoBind"
          >
            绑定 UniSSO
          </button>
        </template>
      </div>
    </SettingsGroup>
  </SettingsSubpage>
</template>

<style scoped lang="scss">
.me-sso__meta {
  display: inline-block;
  margin-left: 8px;
  font-size: 12px;
  color: var(--color-text-tertiary);
}
</style>
