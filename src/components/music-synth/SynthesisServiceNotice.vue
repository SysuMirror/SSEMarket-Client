<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

export type SynthesisNoticeKind = 'feature-disabled' | 'disabled' | 'unconfigured' | 'no-voices' | 'error'

const props = withDefaults(defineProps<{
  kind: SynthesisNoticeKind
  message?: string
  canConfigure?: boolean
}>(), {
  message: '',
  canConfigure: false,
})

const emit = defineEmits<{
  retry: []
}>()

const content = computed(() => {
  switch (props.kind) {
    case 'feature-disabled':
      return {
        icon: 'tabler:lock',
        title: 'AI 合成暂未开放',
        description: '平台尚未开启 AI 音乐合成。开放后，可选择歌曲与音色生成自己的翻唱作品。',
        action: '前往功能开关配置',
        path: '/admin/features',
      }
    case 'disabled':
      return {
        icon: 'tabler:microphone-off',
        title: '语音服务已停用',
        description: '管理员暂时关闭了 Voice Studio 语音能力，AI 音乐合成暂时不可用。',
        action: '前往语音服务配置',
        path: '/admin/voice',
      }
    case 'unconfigured':
      return {
        icon: 'tabler:settings',
        title: '语音服务尚未配置',
        description: 'Voice Studio 的 API Key 尚未配置，暂时无法生成音乐。',
        action: '前往语音服务配置',
        path: '/admin/voice',
      }
    case 'no-voices':
      return {
        icon: 'tabler:users',
        title: '暂未开放音色',
        description: '管理员还没有选择允许用户使用的音色。配置开放音色后，即可开始合成。',
        action: '前往配置开放音色',
        path: '/admin/voice',
      }
    default:
      return {
        icon: 'tabler:alert-circle',
        title: '语音服务暂时不可用',
        description: props.message || '读取语音配置失败，请稍后重试。',
        action: '前往语音服务配置',
        path: '/admin/voice',
      }
  }
})
</script>

<template>
  <section class="service-notice" role="status">
    <span class="service-notice__icon">
      <Icon :icon="content.icon" width="26" height="26" />
    </span>
    <div class="service-notice__body">
      <h2>{{ content.title }}</h2>
      <p>{{ content.description }}</p>
      <div v-if="kind === 'error' || canConfigure" class="service-notice__actions">
        <button
          v-if="kind === 'error'"
          type="button"
          class="music-btn music-btn--secondary"
          @click="emit('retry')"
        >
          <Icon icon="tabler:refresh" width="16" height="16" />
          重试
        </button>
        <RouterLink
          v-if="canConfigure"
          class="music-btn music-btn--primary"
          :to="content.path"
        >
          <Icon icon="tabler:settings" width="16" height="16" />
          {{ content.action }}
        </RouterLink>
        <span v-else-if="kind !== 'error'" class="service-notice__hint">请联系管理员开通或检查配置。</span>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.service-notice {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  padding: clamp(22px, 4vw, 36px);
  border: 1px solid var(--music-line, var(--color-border, #e5e7eb));
  border-radius: 22px;
  background: var(--music-surface, var(--color-card-bg, #fff));
  box-shadow: var(--music-shadow, 0 12px 36px rgba(15, 23, 42, 0.05));
}

.service-notice__icon {
  display: grid;
  width: 52px;
  height: 52px;
  flex: 0 0 52px;
  place-items: center;
  border-radius: 16px;
  background: var(--music-tint, #edf4ff);
  color: var(--music-accent, #2563eb);
}

.service-notice__body {
  min-width: 0;
}

.service-notice h2 {
  margin: 2px 0 8px;
  color: var(--music-ink, var(--color-text, #171a21));
  font-size: 19px;
  font-weight: 700;
}

.service-notice p {
  max-width: 620px;
  margin: 0;
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 14px;
  line-height: 1.75;
}

.service-notice__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
}

.service-notice__hint {
  color: var(--music-muted, var(--color-text-muted, #6b7280));
  font-size: 13px;
}

.music-btn {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 15px;
  border: 1px solid transparent;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color 160ms ease,
    background 160ms ease,
    color 160ms ease,
    transform 160ms ease;

  &:active:not(:disabled) {
    transform: translateY(1px);
  }

  &:focus-visible {
    outline: 3px solid color-mix(in srgb, var(--music-accent, #2563eb) 28%, transparent);
    outline-offset: 2px;
  }

  &--primary {
    border-color: var(--music-accent, #2563eb);
    background: var(--music-accent, #2563eb);
    color: var(--music-accent-ink, #fff);

    &:hover {
      border-color: var(--music-accent-hover, #1d4ed8);
      background: var(--music-accent-hover, #1d4ed8);
    }
  }

  &--secondary {
    border-color: var(--music-line, var(--color-border, #e5e7eb));
    background: var(--music-surface, var(--color-card-bg, #fff));
    color: var(--music-ink, var(--color-text, #171a21));

    &:hover {
      border-color: color-mix(in srgb, var(--music-accent, #2563eb) 45%, var(--music-line, #e5e7eb));
      color: var(--music-accent, #2563eb);
    }
  }
}

@media (max-width: 600px) {
  .service-notice {
    gap: 14px;
    padding: 22px 18px;
  }

  .service-notice__icon {
    width: 44px;
    height: 44px;
    flex-basis: 44px;
    border-radius: 13px;
  }
}
</style>
