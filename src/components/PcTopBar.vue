<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { useTemplateRef } from 'vue'
import ModeButton from '@/components/ModeButton.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useHeaderSearch } from '@/composables/useHeaderSearch'
import { useUserStore } from '@/store/userStore'

defineProps<{
  unreadNoticeNum: number
  unreadChatNum: number
}>()

const sinfo = useTemplateRef<HTMLInputElement>('sinfo')
const { userInfo } = useUserStore()
const {
  onSearchInput,
  search,
  searchModeButtonText,
  searchPlaceholder,
  showRollingPlaceholder,
  toggleSearchMode,
} = useHeaderSearch(sinfo)
</script>

<template>
  <div class="top-bar">
    <RouterLink to="/" class="top-bar__brand" aria-label="软工集市首页">
      <img src="/favicon-32x32.png" alt="" class="top-bar__logo" aria-hidden="true">
      <span class="top-bar__brand-name">软工集市</span>
    </RouterLink>

    <form class="top-bar__search" @submit.prevent="search">
      <label class="top-bar__search-wrap" for="sinfo">
        <input
          id="sinfo"
          ref="sinfo"
          name="sinfo"
          class="top-bar__search-input"
          @input="onSearchInput"
        >
        <button
          type="button"
          class="top-bar__search-toggle"
          @click.stop="toggleSearchMode"
        >
          {{ searchModeButtonText }}
        </button>
        <Transition name="hot-query-roll" mode="out-in">
          <span v-if="showRollingPlaceholder" :key="searchPlaceholder" class="top-bar__search-placeholder">
            {{ searchPlaceholder }}
          </span>
        </Transition>
        <button type="submit" class="top-bar__search-submit" aria-label="搜索">
          <Icon icon="tabler:search" width="19" height="19" aria-hidden="true" />
        </button>
      </label>
    </form>

    <div class="top-bar__actions">
      <RouterLink to="/messages" class="top-bar__action" aria-label="消息">
        <Icon icon="tabler:message" width="22" height="22" aria-hidden="true" />
        <span
          v-if="unreadNoticeNum + unreadChatNum > 0"
          class="top-bar__badge"
        >
          {{ unreadNoticeNum + unreadChatNum > 99 ? '99+' : unreadNoticeNum + unreadChatNum }}
        </span>
      </RouterLink>
      <ModeButton class="top-bar__mode" />
      <RouterLink to="/options" class="top-bar__user" aria-label="个人设置">
        <UserAvatar
          :src="userInfo.avatarURL"
          :user-id="userInfo.userID"
          :user-identity="userInfo.identity"
        />
      </RouterLink>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.top-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--layout-nav-h);
  min-height: var(--layout-nav-h);
  box-sizing: border-box;
  padding: 0 20px;
  background: transparent;
}

/* 窄屏兜底：该组件主要服务于 PC，但被小窗口复用时不允许溢出 */
@media screen and (max-width: 768px) {
  .top-bar {
    gap: 8px;
    padding: 0 12px;
  }

  .top-bar__brand-name {
    display: none;
  }

  .top-bar__search-toggle {
    display: none;
  }

  .top-bar__search-input,
  .top-bar__search-placeholder {
    padding-right: 44px;
  }

  .top-bar__search-placeholder {
    right: 44px;
  }
}

.top-bar__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  text-decoration: none;
}

.top-bar__logo {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  object-fit: contain;
}

.top-bar__brand-name {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: var(--accent);
}

/* 居中胶囊搜索框 */
.top-bar__search {
  flex: 1;
  display: flex;
  justify-content: center;
  min-width: 0;
}

.top-bar__search-wrap {
  --search-toggle-w: 4.2em;
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  max-width: 560px;
  height: 40px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.top-bar__search-input {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 0 calc(var(--search-toggle-w) + 44px) 0 18px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: 14px;

  &::placeholder {
    color: var(--color-text-muted);
  }
}

.top-bar__search-toggle {
  position: absolute;
  right: 40px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  height: 26px;
  width: var(--search-toggle-w);
  margin: 0;
  padding: 0 6px;
  border: none;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.06);
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.1;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: rgba(0, 0, 0, 0.1);
  }
}

.top-bar__search-placeholder {
  position: absolute;
  left: 18px;
  right: calc(var(--search-toggle-w) + 44px);
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1;
  white-space: nowrap;
  text-overflow: ellipsis;
  pointer-events: none;
}

.top-bar__search-submit {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.top-bar__actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.top-bar__action {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.top-bar__badge {
  position: absolute;
  top: 2px;
  right: 0;
  padding: 1px 5px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.4;
}

.top-bar__mode {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);

  &:hover {
    background: var(--color-hover);
  }
}

.top-bar__user.user {
  --userImage: 32px;
  display: inline-flex;
  align-items: center;
  border-radius: var(--radius-full);
}

/* 滚动热词占位动画（沿用原 PcHeader） */
.hot-query-roll-enter-active,
.hot-query-roll-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}

.hot-query-roll-enter-from {
  opacity: 0;
  transform: translateY(55%);
}

.hot-query-roll-leave-to {
  opacity: 0;
  transform: translateY(-55%);
}
</style>
