<script setup lang="ts">
import { SettingsGroup, SettingsSubpage } from '@/components/settings'
import SkinSettings from '@/components/skin/SkinSettings.vue'
</script>

<template>
  <SettingsSubpage title="外观与皮肤">
    <SettingsGroup title="外观">
      <SkinSettings />
    </SettingsGroup>
  </SettingsSubpage>
</template>
