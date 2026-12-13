<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import UserAvatar from '@/components/UserAvatar.vue'
import { colorMode, setColorMode, type ColorMode } from '@/composables/useColorMode'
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
  /** 图标位置渲染当前用户头像 */
  avatar?: boolean
}

/** 是否已登录（userID > 0）；未登录时「我」项指向登录页 */
const isLoggedIn = computed(() => userInfo.userID > 0)

/* —— 主列表：高频核心入口（末尾为「我」） —— */
const items = computed<SidebarItem[]>(() => [
  { to: '/', label: '发现', icon: 'tabler:home', exact: true },
  { to: '/smart-xiaoqiu', label: '小秋', icon: 'tabler:sparkles', mark: 'AI' },
  { to: '/partitions', label: '分区广场', icon: 'tabler:layout-grid' },
  { to: '/course', label: '课程专区', icon: 'tabler:book' },
  { to: '/rating', label: '打分', icon: 'tabler:star' },
  { to: '/shop', label: '商城', icon: 'tabler:shopping-bag' },
  { to: '/music', label: '音乐', icon: 'tabler:music' },
  { to: '/workbench', label: '工作台', icon: 'tabler:apps' },
  isLoggedIn.value
    ? { to: `/user/${userInfo.userID}`, label: '我', icon: 'tabler:user', avatar: true }
    : { to: '/auth/login', label: '登录', icon: 'tabler:user' },
])

/* —— 「更多」面板：低频入口收纳（路由项 + 关于我们外链） —— */
const moreItems: SidebarItem[] = [
  { to: '/messages', label: '消息', icon: 'tabler:message', badge: true },
  { to: '/save', label: '收藏', icon: 'tabler:bookmark' },
  { to: '/history', label: '历史', icon: 'tabler:history' },
  { to: '/feedback', label: '反馈', icon: 'tabler:flag' },
  { to: '/options', label: '设置', icon: 'tabler:settings' },
]

/* —— 显示模式三段切换（浅色 / 深色 / 跟随系统），状态由 useColorMode 单例托管 —— */
const colorModeOptions: { value: ColorMode, label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'auto', label: '跟随系统' },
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
          <UserAvatar
            v-if="item.avatar"
            class="pc-sidebar__nav-avatar"
            :src="userInfo.avatarURL"
            :user-id="userInfo.userID"
            :user-identity="userInfo.identity"
          />
          <Icon v-else :icon="item.icon" width="24" height="24" aria-hidden="true" />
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
            <!-- 显示模式：三段切换，独立于路由项的一行设置（侧栏较窄，选项用纯文字 pill） -->
            <div class="pc-sidebar__item pc-sidebar__mode-row">
              <span class="pc-sidebar__label">显示模式</span>
              <div class="pc-mode-seg" role="radiogroup" aria-label="显示模式">
                <button
                  v-for="opt in colorModeOptions"
                  :key="opt.value"
                  type="button"
                  class="pc-mode-seg__opt"
                  :class="{ 'pc-mode-seg__opt--active': colorMode === opt.value }"
                  role="radio"
                  :aria-checked="colorMode === opt.value"
                  @click="setColorMode(opt.value)"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
            <a
              href="https://ssemarket.cn/2026/08/20/%E8%BD%AF%E5%B7%A5%E9%9B%86%E5%B8%82%E5%B9%B3%E5%8F%B0%E7%9F%A9%E9%98%B5/"
              target="_blank"
              rel="noopener"
              class="pc-sidebar__item"
              @click="closeMore"
            >
              <span class="pc-sidebar__icon">
                <Icon icon="tabler:info-circle" width="22" height="22" aria-hidden="true" />
              </span>
              <span class="pc-sidebar__label">关于我们</span>
            </a>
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
  width: 200px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 10px calc(14px + var(--music-bar-h, 0px));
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
  padding: 11px 12px;
  min-height: 46px;
  border-radius: var(--radius-full);
  color: var(--color-text);
  font-size: 16px;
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

/* 「我」项的当前用户头像：24px 圆形，与图标列对齐 */
.pc-sidebar__nav-avatar.user {
  --userImage: 26px;
  width: auto;
  flex-direction: row;
  align-items: center;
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
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 「更多」容器：面板的相对定位锚点 */
.pc-sidebar__more {
  position: relative;
}

/* 向上展开的收纳面板：与侧栏左右边缘对齐（负 margin 抵消侧栏内边距），
   token 取色，暗色自动适配；宽度加放以便容纳显示模式行 */
.pc-sidebar__panel {
  position: absolute;
  left: -12px;
  bottom: calc(100% + 8px);
  z-index: 30;
  box-sizing: border-box;
  width: calc(100% + 56px);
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

/* 显示模式行：侧栏窄，改为上下两行——标签一行、分段控件占满下一行，
   避免横向挤压截断；行体不可点（与可点行区分），交互集中在分段控件 */
.pc-sidebar__mode-row {
  flex-wrap: wrap;
  row-gap: 6px;
  cursor: default;

  .pc-sidebar__label {
    font-size: 14px;
  }

  &:hover {
    background: transparent;
  }
}

/* 分段控件：浅灰轨道，选中项白底浮起（暗色跟随 token 自动适配）；独占一行时三选项均分宽度 */
.pc-mode-seg {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-basis: 100%;
  padding: 2px;
  border-radius: var(--radius-full);
  background: var(--color-hover);
  flex-shrink: 0;
}

.pc-mode-seg__opt {
  appearance: none;
  border: none;
  flex: 1;
  padding: 3px 6px;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    color: var(--color-text);
  }

  &--active {
    background: var(--color-card);
    color: var(--accent);
    font-weight: 600;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
  }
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
</style>
