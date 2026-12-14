<script setup lang="ts">
import { Icon } from '@iconify/vue'

const { identity = '', noTip = false } = defineProps<{
  identity?: string
  noTip?: boolean
}>()

const identityIcon = {
  teacher: 'tabler:school',
  organization: 'tabler:bolt',
}

const identityName = {
  teacher: '教师',
  organization: '组织',
}
</script>

<template>
  <div
    v-if="identity in identityIcon"
    class="user-identity"
    :class="[`identity-${identity}`]"
  >
    <Icon
      :icon="identityIcon[identity as 'teacher'|'organization']"
      class="user-identity__icon"
      width="11"
      height="11"
      aria-hidden="true"
    />
    <div v-if="!noTip" class="user-identity__tip">
      {{ identityName[identity as 'teacher'|'organization'] }}
    </div>
  </div>
</template>

<style lang="scss" scoped>
/* 头像右下角身份角标：主色/等级色小圆徽 + 悬停名称提示 */
.user-identity {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  border-radius: var(--radius-full);
  box-shadow: 0 0 0 2px var(--color-card);
  color: var(--color-card);
  cursor: help;

  .user-identity__icon {
    flex-shrink: 0;
  }

  /* 悬停名称提示：文字色做底、卡片色做字，亮暗自动反转 */
  .user-identity__tip {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 2000;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    background: var(--color-text);
    color: var(--color-card);
    font-size: 11px;
    line-height: 1.5;
    white-space: nowrap;
    word-break: keep-all;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease;

    &::after {
      content: ' ';
      position: absolute;
      width: 4px;
      height: 4px;
      transform: rotate(45deg);
      bottom: -2px;
      left: calc(50% - 2px);
      background: inherit;
    }
  }

  &:hover .user-identity__tip {
    opacity: 1;
  }

  &.identity-teacher {
    background: var(--color-primary);
  }

  &.identity-organization {
    background: var(--color-level);
  }
}
</style>
