<script lang="ts" setup>
import { Icon } from '@iconify/vue'

const { noSave = false, compact = false, isPrivate = false, showPrivacy = true, canPin = false, isPinned = false } = defineProps<{
  noSave?: boolean
  isSaved?: boolean
  isSelf: boolean
  isPrivate?: boolean
  showPrivacy?: boolean
  /** 评论区等场景：更小按钮 */
  compact?: boolean
  /** 是否显示置顶按钮（仅自己帖+主页分区+有权限） */
  canPin?: boolean
  /** 当前是否已置顶 */
  isPinned?: boolean
}>()
const emits = defineEmits(['userAction'])
function handleSave() {
  emits('userAction', 'save')
}
function handleDelete() {
  emits('userAction', 'delete')
}
function handlePrivacy() {
  emits('userAction', 'privacy')
}
function handlePin() {
  emits('userAction', isPinned ? 'unpin' : 'pin')
}
</script>

<template>
  <div class="user-buttons" :class="{ 'user-buttons--compact': compact }">
    <button
      v-if="!noSave"
      type="button"
      class="user-buttons__btn user-buttons__save"
      :class="{ 'user-buttons__btn--on': isSaved }"
      :aria-label="isSaved ? '取消收藏' : '收藏'"
      :aria-pressed="!!isSaved"
      @click.stop.prevent="handleSave"
    >
      <Icon
        :icon="isSaved ? 'tabler:bookmark-filled' : 'tabler:bookmark'"
        class="user-buttons__icon"
        width="15"
        height="15"
        aria-hidden="true"
      />
      <span class="user-buttons__label">{{ isSaved ? '已收藏' : '收藏' }}</span>
    </button>

    <button
      v-if="canPin"
      type="button"
      class="user-buttons__btn user-buttons__pin"
      :class="{ 'user-buttons__btn--on': isPinned }"
      :aria-label="isPinned ? '取消置顶' : '置顶 1 小时'"
      :aria-pressed="!!isPinned"
      @click.stop.prevent="handlePin"
    >
      <Icon
        icon="tabler:pinned-filled"
        class="user-buttons__icon"
        width="15"
        height="15"
        aria-hidden="true"
      />
      <span class="user-buttons__label">{{ isPinned ? '取消置顶' : '置顶' }}</span>
    </button>

    <button
      v-if="isSelf && showPrivacy"
      type="button"
      class="user-buttons__btn user-buttons__privacy"
      :class="{ 'user-buttons__btn--on': isPrivate }"
      :aria-label="isPrivate ? '取消仅自己可见' : '设为仅自己可见'"
      :aria-pressed="!!isPrivate"
      @click.stop.prevent="handlePrivacy"
    >
      <Icon
        :icon="isPrivate ? 'tabler:lock-filled' : 'tabler:lock-open'"
        class="user-buttons__icon"
        width="15"
        height="15"
        aria-hidden="true"
      />
      <span class="user-buttons__label">{{ isPrivate ? '仅自己可见' : '设为私密' }}</span>
    </button>

    <button
      v-if="isSelf"
      type="button"
      class="user-buttons__btn user-buttons__btn--danger user-buttons__delete"
      aria-label="删除"
      @click.stop.prevent="handleDelete"
    >
      <Icon
        icon="tabler:trash"
        class="user-buttons__icon"
        width="15"
        height="15"
        aria-hidden="true"
      />
      <span class="user-buttons__label">删除</span>
    </button>
  </div>
</template>

<style lang="scss" scoped>
/* 帖子管理操作：无边框图标化 pill 工具行，激活态用主色软底 */
.user-buttons {
  display: flex;
  flex-shrink: 0;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
}

.user-buttons__btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 32px;
  padding: 4px 12px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &:active {
    transform: scale(0.97);
  }

  /* 激活 / 已收藏 / 已置顶 / 私密：主色软底高亮 */
  &--on,
  &--on:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

/* 删除：hover 时转危险红 */
.user-buttons__btn--danger:hover,
.user-buttons__btn--danger:focus-visible {
  background: var(--color-error-soft);
  color: var(--color-error);
}

.user-buttons__icon {
  flex-shrink: 0;
}

.user-buttons__label {
  line-height: 1;
  white-space: nowrap;
}

/* 评论区等紧凑场景 */
.user-buttons--compact {
  gap: 4px;

  .user-buttons__btn {
    min-height: 26px;
    padding: 2px 9px;
    font-size: 11px;
  }

  .user-buttons__icon {
    width: 13px;
    height: 13px;
  }
}

/* 窄屏：只留图标，保证点按面积 */
@media screen and (max-width: 420px) {
  .user-buttons__label {
    display: none;
  }

  .user-buttons__btn {
    width: 40px;
    min-width: 40px;
    min-height: 40px;
    padding: 4px 0;
  }

  .user-buttons--compact .user-buttons__btn {
    width: 40px;
    min-width: 40px;
    min-height: 40px;
    padding: 2px 0;
  }
}
</style>
