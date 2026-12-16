<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useRouter } from 'vue-router'

defineProps<{
  title: string
}>()

const router = useRouter()

function goBack() {
  const state = window.history.state as { back?: string | null } | null
  if (state?.back)
    router.back()
  else
    void router.push('/me')
}
</script>

<template>
  <div class="settings-subpage">
    <header class="settings-subpage__head">
      <button type="button" class="settings-subpage__back" aria-label="返回" @click="goBack">
        <Icon icon="tabler:chevron-left" width="22" height="22" aria-hidden="true" />
        <span>返回</span>
      </button>
      <h1 class="settings-subpage__title">
        {{ title }}
      </h1>
      <span class="settings-subpage__spacer" aria-hidden="true" />
    </header>
    <div class="settings-subpage__body">
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
.settings-subpage {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  min-height: 100%;
  box-sizing: border-box;
  color: var(--color-text);

  &__head {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 8px 10px;
    background: var(--color-bg);
  }

  &__back {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    min-width: 64px;
    padding: 6px 2px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--accent);
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      background: var(--color-hover);
    }
  }

  &__title {
    flex: 1;
    min-width: 0;
    margin: 0;
    text-align: center;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--color-text);
  }

  &__spacer {
    min-width: 64px;
  }

  &__body {
    padding: 0 14px 2rem;
  }
}
</style>

<style lang="scss">
.settings-panel {
  padding: 14px 16px;
}

.settings-hint {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary);

  &--flush {
    margin: 0;
  }

  &--foot {
    margin: 14px 4px 0;
  }
}

.settings-form-btn {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &--primary {
    background: var(--accent);
    color: #fff;

    &:hover {
      background: var(--accent-hover);
    }
  }

  &--secondary {
    background: var(--color-card);
    border-color: var(--color-border-strong);
    color: var(--accent);

    &:hover {
      background: var(--color-hover);
    }
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.settings-panel > .settings-form-btn + .settings-input {
  margin-top: 12px;
}
</style>
