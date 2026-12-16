<script setup lang="ts">
import type { AppPlatform } from '@/utils/appPlatform'
import type { AppRelease } from '@/utils/appRelease'
import { computed, onMounted, ref } from 'vue'
import { fetchLatestAppRelease } from '@/api/appReleases'
import { showMsg } from '@/components/MessageBox'
import { SettingsGroup, SettingsRow, SettingsSubpage } from '@/components/settings'
import { resolveAppDownloadOnline, triggerAppDownload } from '@/config/appDownload'
import { detectAppPlatform } from '@/utils/appPlatform'
import { APP_PLATFORM_LABELS, APP_RELEASE_PLATFORM_ORDER, formatBytes } from '@/utils/appRelease'

const appRelease = ref<AppRelease | null>(null)
const loading = ref(true)
const currentAppPlatform = detectAppPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0).platform

const appReleaseNotes = computed(() => appRelease.value?.notes.join('；') ?? '')

const appDownloadRows = computed(() => {
  const release = appRelease.value
  if (!release)
    return []
  return APP_RELEASE_PLATFORM_ORDER
    .filter(platform => !!release.platforms[platform]?.url)
    .map((platform) => {
      const p = release.platforms[platform]!
      const hint = [formatBytes(p.size), p.publishedAt || release.publishedAt].filter(Boolean).join(' · ')
      return {
        platform,
        label: `${APP_PLATFORM_LABELS[platform] ?? platform}${platform === currentAppPlatform ? '（当前设备）' : ''}`,
        value: `v${p.version || release.version}`,
        hint,
      }
    })
})

async function loadAppRelease() {
  try {
    appRelease.value = await fetchLatestAppRelease()
  }
  finally {
    loading.value = false
  }
}

async function downloadPlatform(platform: AppPlatform) {
  const url = appRelease.value?.platforms[platform]?.url
  if (!url) {
    showMsg(`暂未提供 ${APP_PLATFORM_LABELS[platform] ?? platform} 版安装包`, 'warning')
    return
  }
  triggerAppDownload(url)
}

async function handleDownloadApp() {
  const target = await resolveAppDownloadOnline()
  if (!target.supported) {
    showMsg(`暂未提供 ${target.label} 版 App，请继续使用网页版`, 'warning')
    return
  }
  if (!target.url) {
    showMsg('App 正在开发中，敬请期待')
    return
  }
  triggerAppDownload(target.url)
}

onMounted(() => {
  void loadAppRelease()
})
</script>

<template>
  <SettingsSubpage title="下载 App">
    <SettingsGroup title="下载 App">
      <template v-if="appRelease">
        <SettingsRow
          label="最新版本"
          :value="`v${appRelease.version}`"
          :hint="appReleaseNotes || `发布于 ${appRelease.publishedAt}`"
        />
        <SettingsRow
          v-for="row in appDownloadRows"
          :key="row.platform"
          :label="row.label"
          :value="row.value"
          :hint="row.hint"
          clickable
          @click="downloadPlatform(row.platform)"
        />
      </template>
      <SettingsRow
        v-else-if="loading"
        label="正在获取最新版本…"
        hint="Android / Windows / Linux"
      />
      <SettingsRow
        v-else
        label="软工集市 App 预览版"
        hint="Android / Windows / Linux，点击按当前设备下载"
        clickable
        @click="handleDownloadApp"
      />
    </SettingsGroup>
  </SettingsSubpage>
</template>
