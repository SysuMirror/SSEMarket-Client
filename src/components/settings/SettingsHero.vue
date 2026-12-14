<script setup lang="ts">
import { Icon } from '@iconify/vue'

defineProps<{
  avatarSrc: string
  name: string
  uid: number
  phone: string
  levelLabel: string
  levelClass: string
  expPercent: number
  score: number
  expTarget: number
  nextLevelLabel: string
}>()
defineEmits<{
  uploadAvatar: [event: Event]
  editProfile: []
  avatarError: []
}>()
</script>

<template>
  <section class="settings-hero">
    <div class="settings-hero__card">
      <div class="settings-hero__main">
        <label class="settings-hero__avatar-wrap" title="点击更换头像">
          <img
            class="settings-hero__avatar"
            :src="avatarSrc"
            alt="头像"
            loading="lazy"
            @error="$emit('avatarError')"
          >
          <span class="settings-hero__avatar-badge" aria-hidden="true">
            <Icon icon="tabler:camera" width="11" height="11" />
          </span>
          <input
            type="file"
            accept="image/*"
            class="settings-hero__file-input"
            @change="$emit('uploadAvatar', $event)"
          >
        </label>
        <div class="settings-hero__info">
          <p class="settings-hero__name">
            {{ name || '未设置昵称' }}
          </p>
          <p class="settings-hero__meta">
            UID {{ uid || '—' }} · {{ phone || '—' }}
          </p>
          <div class="settings-hero__level-row">
            <span class="settings-hero__level-badge" :class="levelClass">{{ levelLabel }}</span>
            <span class="settings-hero__exp-text">{{ score }} / {{ expTarget }} 经验</span>
            <span class="settings-hero__next-level">下一级 {{ nextLevelLabel }}</span>
          </div>
          <div
            class="settings-hero__progress"
            role="progressbar"
            :aria-valuenow="expPercent"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="settings-hero__progress-fill" :style="{ width: `${expPercent}%` }" />
          </div>
        </div>
      </div>
      <button type="button" class="settings-hero__edit-btn" @click="$emit('editProfile')">
        <Icon icon="tabler:pencil" width="14" height="14" aria-hidden="true" />
        编辑资料
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
/* 资料头卡：通用内容卡（卡底 + 1px 边框 + 大圆角，无阴影），头像可点换 */
.settings-hero {
  position: relative;

  &__card {
    position: relative;
    padding: 16px;
    background: var(--color-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  &__main {
    display: flex;
    gap: 14px;
    align-items: flex-start;
  }

  &__avatar-wrap {
    position: relative;
    flex-shrink: 0;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    overflow: hidden;
    cursor: pointer;
    background: var(--color-skeleton);
  }

  &__avatar {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__avatar-badge {
    position: absolute;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--color-card);
    border: 1px solid var(--color-border);
    color: var(--accent);
    box-sizing: border-box;
  }

  &__file-input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
    font-size: 0;
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &__name {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--color-text);
    word-break: break-word;
  }

  &__meta {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--color-text-muted);
  }

  &__level-row {
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__level-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: var(--radius-full);
    font-size: 11px;
    font-weight: 600;
    background: var(--accent-soft);
    color: var(--accent);
  }

  &__exp-text {
    font-size: 11px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  &__next-level {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  &__progress {
    margin-top: 8px;
    height: 5px;
    background: var(--color-tag-bg);
    border-radius: var(--radius-full);
    overflow: hidden;
  }

  &__progress-fill {
    height: 100%;
    background: var(--color-primary);
    border-radius: var(--radius-full);
    transition: width 0.35s ease;
  }

  &__edit-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    margin-top: 14px;
    width: 100%;
    padding: 9px 16px;
    background: var(--color-tag-bg);
    border: none;
    border-radius: var(--radius-full);
    font-size: 13px;
    font-weight: 500;
    font-family: inherit;
    color: var(--color-text);
    cursor: pointer;
    transition: background 0.15s ease;

    &:hover {
      background: var(--color-hover);
      color: var(--color-text);
    }

    &:active {
      transform: scale(0.98);
    }
  }
}
</style>
