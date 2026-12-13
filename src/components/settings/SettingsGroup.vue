<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>

<template>
  <section class="settings-group">
    <p class="settings-group__title">
      {{ title }}
    </p>
    <div class="settings-group__card">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
/* 设置分组：小标题 + 分组卡（通用内容卡：卡底 + 1px 边框 + 大圆角，无阴影） */
.settings-group {
  margin-top: 16px;

  &__title {
    margin: 0 0 6px 6px;
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.04em;
    color: var(--color-text-muted);
  }

  &__card {
    background: var(--color-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
}
</style>
