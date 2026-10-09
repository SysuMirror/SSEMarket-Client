<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { useRoute, useRouter } from 'vue-router'
import ModeButton from '@/components/ModeButton.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/store/userStore'

defineProps<{
  unreadNoticeNum: number
  unreadChatNum: number
}>()

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

interface SidebarItem {
  to: string
  label: string
  icon: string
  /** 仅完全相等时高亮（用于 '/'） */
  exact?: boolean
  /** 是否展示未读徽标 */
  badge?: boolean
  /** 名称旁的小标识（如 AI） */
  mark?: string
}

const items: SidebarItem[] = [
  { to: '/', label: '发现', icon: 'tabler:home', exact: true },
  { to: '/partitions', label: '分区广场', icon: 'tabler:layout-grid' },
  { to: '/course', label: '课程专区', icon: 'tabler:book' },
  { to: '/rating', label: '打分', icon: 'tabler:star' },
  { to: '/shop', label: '商城', icon: 'tabler:shopping-bag' },
  { to: '/music', label: '音乐', icon: 'tabler:music' },
  { to: '/smart-xiaoqiu', label: '小秋', icon: 'tabler:sparkles', mark: 'AI' },
  { to: '/messages', label: '消息', icon: 'tabler:message', badge: true },
  { to: '/workbench', label: '工作台', icon: 'tabler:apps' },
  { to: '/save', label: '收藏', icon: 'tabler:bookmark' },
  { to: '/history', label: '历史', icon: 'tabler:history' },
  { to: '/feedback', label: '反馈', icon: 'tabler:flag' },
]

function isActive(to: string, exact?: boolean) {
  return exact ? route.path === to : route.path.startsWith(to)
}
</script>

<template>
  <aside class="pc-sidebar">
    <button type="button" class="pc-sidebar__publish" @click="router.push('/post')">
      <Icon icon="tabler:plus" width="19" height="19" aria-hidden="true" />
      发布
    </button>

    <nav class="pc-sidebar__nav" aria-label="主导航">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        class="pc-sidebar__item"
        :class="{ 'pc-sidebar__item--active': isActive(item.to, item.exact) }"
      >
        <span class="pc-sidebar__icon">
          <Icon :icon="item.icon" width="22" height="22" aria-hidden="true" />
        </span>
        <span class="pc-sidebar__label">
          {{ item.label }}
          <sup v-if="item.mark" class="pc-sidebar__mark">{{ item.mark }}</sup>
        </span>
        <span
          v-if="item.badge && unreadNoticeNum + unreadChatNum > 0"
          class="pc-sidebar__badge"
        >
          {{ unreadNoticeNum + unreadChatNum > 99 ? '99+' : unreadNoticeNum + unreadChatNum }}
        </span>
      </RouterLink>
    </nav>

    <div class="pc-sidebar__foot">
      <RouterLink :to="`/user/${userInfo.userID}`" class="pc-sidebar__item pc-sidebar__user">
        <UserAvatar
          class="pc-sidebar__user-avatar"
          :src="userInfo.avatarURL"
          :user-id="userInfo.userID"
          :user-identity="userInfo.identity"
        />
        <span class="pc-sidebar__label pc-sidebar__user-name">{{ userInfo.name || '未登录' }}</span>
      </RouterLink>
      <RouterLink to="/options" class="pc-sidebar__item">
        <span class="pc-sidebar__icon">
          <Icon icon="tabler:settings" width="22" height="22" aria-hidden="true" />
        </span>
        <span class="pc-sidebar__label">设置</span>
      </RouterLink>
      <div class="pc-sidebar__item pc-sidebar__mode-row">
        <span class="pc-sidebar__icon">
          <ModeButton />
        </span>
        <span class="pc-sidebar__label">深色模式</span>
      </div>
    </div>
  </aside>
</template>

<style lang="scss" scoped>
.pc-sidebar {
  position: fixed;
  top: var(--layout-header-h);
  bottom: 0;
  left: 0;
  z-index: 2000;
  width: 240px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 12px calc(14px + var(--music-bar-h, 0px));
  background: var(--color-card);
  border-right: 1px solid var(--color-border);
  overflow-y: auto;
  overflow-x: hidden;
}

.pc-sidebar__publish {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  margin: 0 0 10px;
  padding: 11px 16px;
  border-radius: var(--radius-full);
  background: var(--color-to-post-bg);
  color: var(--color-to-post);
  font-size: 15px;
  font-weight: 600;
  transition: filter 0.15s ease, transform 0.1s ease;

  &:hover {
    filter: brightness(1.08);
    background: var(--color-to-post-bg);
  }

  &:active {
    transform: scale(0.98);
  }
}

.pc-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pc-sidebar__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-full);
  color: var(--color-text);
  font-size: 15px;
  text-decoration: none;
  transition: background 0.15s ease, color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
  }

  &--active {
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-weight: 700;

    .pc-sidebar__icon {
      color: var(--color-text);
    }
  }
}

.pc-sidebar__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  flex-shrink: 0;
  color: var(--color-text-secondary);
  transition: color 0.15s ease;
}

.pc-sidebar__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* AI 小标识：小秋专属绿，上标形态 */
.pc-sidebar__mark {
  display: inline-block;
  margin-left: 1px;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(47, 191, 159, 0.14);
  color: #2fbf9f;
  font-size: 9px;
  font-weight: 700;
  line-height: 13px;
  letter-spacing: 0.5px;
  vertical-align: 4px;
}

.pc-sidebar__badge {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
}

.pc-sidebar__foot {
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pc-sidebar__user.user {
  --userImage: 26px;
}

.pc-sidebar__user-avatar {
  flex-shrink: 0;
}

.pc-sidebar__user-name {
  font-size: 14px;
}

.pc-sidebar__mode-row {
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
  }
}

.pc-sidebar__mode-row .pc-sidebar__icon :deep(svg) {
  width: 22px;
  height: 22px;
}
</style>
