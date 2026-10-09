<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSelfAllInfo } from '@/api/info/getInfo'
import ModeButton from '@/components/ModeButton.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/store/userStore'
import { levelClassHandler, levelNameHandler } from '@/utils/level'

defineProps<{
  unreadNoticeNum: number
  unreadChatNum: number
}>()

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

/* —— 底部用户区 —— */
/** 当前用户等级分：null 表示尚未拉取到，等级行先不渲染 */
const userScore = ref<number | null>(null)

/** 是否已登录（userID > 0 时展示完整资料行） */
const isLoggedIn = computed(() => userInfo.userID > 0)

/** 登录态点击去个人主页，未登录去登录页 */
const userLink = computed(() => (isLoggedIn.value ? `/user/${userInfo.userID}` : '/auth/login'))

/** 昵称为空时兜底文案 */
const displayName = computed(() => userInfo.name || '未登录')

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

/* —— 主列表：高频核心入口 —— */
const items: SidebarItem[] = [
  { to: '/', label: '发现', icon: 'tabler:home', exact: true },
  { to: '/partitions', label: '分区广场', icon: 'tabler:layout-grid' },
  { to: '/course', label: '课程专区', icon: 'tabler:book' },
  { to: '/rating', label: '打分', icon: 'tabler:star' },
  { to: '/shop', label: '商城', icon: 'tabler:shopping-bag' },
  { to: '/music', label: '音乐', icon: 'tabler:music' },
  { to: '/smart-xiaoqiu', label: '小秋', icon: 'tabler:sparkles', mark: 'AI' },
  { to: '/workbench', label: '工作台', icon: 'tabler:apps' },
]

/* —— 「更多」面板：低频入口收纳（路由项 + 深色模式行） —— */
const moreItems: SidebarItem[] = [
  { to: '/messages', label: '消息', icon: 'tabler:message', badge: true },
  { to: '/save', label: '收藏', icon: 'tabler:bookmark' },
  { to: '/history', label: '历史', icon: 'tabler:history' },
  { to: '/feedback', label: '反馈', icon: 'tabler:flag' },
  { to: '/options', label: '设置', icon: 'tabler:settings' },
]

function isActive(to: string, exact?: boolean) {
  return exact ? route.path === to : route.path.startsWith(to)
}

/* —— 「更多」面板开关 —— */
const isMoreOpen = ref(false)

/** 包住「更多」行与面板的容器：外点关闭时的包含判断锚点 */
const moreRef = ref<HTMLElement | null>(null)

/** 当前路由落在面板内时，「更多」行显示小圆点提示 */
const moreActive = computed(() => moreItems.some(item => isActive(item.to, item.exact)))

function toggleMore() {
  isMoreOpen.value = !isMoreOpen.value
}

function closeMore() {
  isMoreOpen.value = false
}

/** 点击面板与「更多」行以外任意处关闭面板 */
function onDocumentClick(e: MouseEvent) {
  if (!isMoreOpen.value)
    return
  if (moreRef.value && !moreRef.value.contains(e.target as Node))
    closeMore()
}

/** ESC 关闭面板 */
function onDocumentKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape')
    closeMore()
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)

  // 已登录时静默拉取一次完整资料以取得 score；接口挂掉不影响侧栏其余功能
  if (!isLoggedIn.value)
    return
  getSelfAllInfo(userInfo.userID)
    .then((info) => {
      userScore.value = info.score
    })
    .catch(() => {
      // 静默失败：等级徽章保持隐藏
    })
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
})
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
      <!-- 用户区保留在 foot 原位 -->
      <RouterLink :to="userLink" class="pc-sidebar__item pc-sidebar__user">
        <UserAvatar
          class="pc-sidebar__user-avatar"
          :src="userInfo.avatarURL"
          :user-id="userInfo.userID"
          :user-identity="userInfo.identity"
        />
        <span class="pc-sidebar__user-meta">
          <span class="pc-sidebar__user-name">{{ displayName }}</span>
          <!-- 等级行：score 拉取成功前不显示 -->
          <span
            v-if="userScore !== null"
            class="pc-sidebar__user-level"
            :class="levelClassHandler(userScore)"
          >{{ levelNameHandler(userScore) }}</span>
        </span>
      </RouterLink>

      <!-- 「更多」行 + 向上弹出的收纳面板 -->
      <div ref="moreRef" class="pc-sidebar__more">
        <button
          type="button"
          class="pc-sidebar__item pc-sidebar__more-btn"
          :class="{ 'pc-sidebar__item--active': isMoreOpen }"
          aria-haspopup="true"
          :aria-expanded="isMoreOpen"
          @click="toggleMore"
        >
          <span class="pc-sidebar__icon">
            <Icon icon="tabler:dots" width="22" height="22" aria-hidden="true" />
          </span>
          <span class="pc-sidebar__label">更多</span>
          <!-- 消息入口收在面板内：有未读时在「更多」行给出数字提示 -->
          <span
            v-if="unreadNoticeNum + unreadChatNum > 0"
            class="pc-sidebar__badge"
          >
            {{ unreadNoticeNum + unreadChatNum > 99 ? '99+' : unreadNoticeNum + unreadChatNum }}
          </span>
          <!-- 面板内路由激活时的小圆点提示（无未读时） -->
          <span v-else-if="moreActive" class="pc-sidebar__more-dot" aria-hidden="true" />
        </button>

        <Transition name="pc-more">
          <div v-if="isMoreOpen" class="pc-sidebar__panel">
            <RouterLink
              v-for="item in moreItems"
              :key="item.to"
              :to="item.to"
              class="pc-sidebar__item"
              :class="{ 'pc-sidebar__item--active': isActive(item.to, item.exact) }"
              @click="closeMore"
            >
              <span class="pc-sidebar__icon">
                <Icon :icon="item.icon" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="pc-sidebar__label">{{ item.label }}</span>
              <span
                v-if="item.badge && unreadNoticeNum + unreadChatNum > 0"
                class="pc-sidebar__badge"
              >
                {{ unreadNoticeNum + unreadChatNum > 99 ? '99+' : unreadNoticeNum + unreadChatNum }}
              </span>
            </RouterLink>
            <div class="pc-sidebar__item pc-sidebar__mode-row">
              <span class="pc-sidebar__icon">
                <ModeButton />
              </span>
              <span class="pc-sidebar__label">深色模式</span>
            </div>
          </div>
        </Transition>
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

/* 「更多」行原生 button 重置：放在 .pc-sidebar__item 之前，
   共用外观（hover 底、字号、激活字重）由后面的规则覆盖 */
.pc-sidebar__more-btn {
  appearance: none;
  width: 100%;
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  text-align: left;
  cursor: pointer;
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

/* 「更多」容器：面板的相对定位锚点 */
.pc-sidebar__more {
  position: relative;
}

/* 向上展开的收纳面板：与侧栏左右边缘对齐（负 margin 抵消侧栏内边距），
   token 取色，暗色自动适配 */
.pc-sidebar__panel {
  position: absolute;
  left: -12px;
  bottom: calc(100% + 8px);
  z-index: 30;
  box-sizing: border-box;
  width: calc(100% + 24px);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-float);
  transform-origin: bottom left;
}

/* 面板出入场：轻量上浮 + 淡入 */
.pc-more-enter-active,
.pc-more-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.pc-more-enter-from,
.pc-more-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.98);
}

/* 「更多」行小圆点：当前路由收纳在面板内时的提示 */
.pc-sidebar__more-dot {
  margin-left: auto;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-like);
  flex-shrink: 0;
}

/* 底部用户区：40px 头像 + 右侧两行（昵称 / 等级徽章）。
   UserAvatar 根默认 width:100% 且纵向排列，这里强制横向紧凑 */
.pc-sidebar__user-avatar.user {
  --userImage: 40px;
  width: auto;
  flex-direction: row;
  align-items: center;
}

.pc-sidebar__user-avatar {
  flex-shrink: 0;
}

.pc-sidebar__user-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.pc-sidebar__user-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-text);
}

/* 等级徽章：沿用个人主页 profile-badge 的主色胶囊，缩小适配侧栏；色值走 token，暗色自动适配 */
.pc-sidebar__user-level {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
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
