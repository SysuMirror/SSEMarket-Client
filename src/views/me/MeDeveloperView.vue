<script setup lang="ts">
import ApiTokenPanel from '@/components/ApiTokenPanel.vue'
import { SettingsGroup, SettingsSubpage } from '@/components/settings'
</script>

<template>
  <SettingsSubpage title="开发者">
    <SettingsGroup title="开发者">
      <div class="settings-panel">
        <p class="settings-hint">
          个人访问令牌（PAT）用于 MCP 等对外调用，请妥善保管。
        </p>
        <ApiTokenPanel />
      </div>
    </SettingsGroup>
  </SettingsSubpage>
</template>
