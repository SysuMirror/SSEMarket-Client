<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import ModeButton from '@/components/ModeButton.vue'
import { useHeaderSearch } from '@/composables/useHeaderSearch'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'

const props = defineProps<{
  unreadNoticeNum: number
  unreadChatNum: number
  menuOpen?: boolean
}>()

const emit = defineEmits<{
  'update:menuOpen': [value: boolean]
}>()

const router = useRouter()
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
const defaultAvatar = computed(() => defaultAvatarFor(userInfo.userID))
const headerAvatarSrc = ref('')

watch(
  () => userInfo.avatarURL,
  (u) => {
    headerAvatarSrc.value = (u && u.trim()) ? u : defaultAvatar.value
  },
  { immediate: true },
)

function onHeaderAvatarError() {
  if (headerAvatarSrc.value !== defaultAvatar.value)
    headerAvatarSrc.value = defaultAvatar.value
}

const isMenuOpen = computed({
  get: () => props.menuOpen ?? true,
  set: (value: boolean) => emit('update:menuOpen', value),
})

// 检查是否可以返回上一页
// 使用performance.navigation或performance.getEntriesByType来检测
const canGoBack = computed(() => {
  // 如果当前路径不是根路径，通常可以返回
  const currentPath = router.currentRoute.value.path
  if (currentPath !== '/') {
    return true
  }
  // 检查是否有历史记录
  return window.history.length > 1
})

function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value
}

function goBack() {
  if (canGoBack.value) {
    router.back()
  }
}
</script>

<template>
  <!-- PWA模式下的常驻侧边栏菜单 -->
  <div class="pwa-sidebar" :class="{ collapsed: !isMenuOpen }">
    <div class="sidebar-header" />
    <nav class="sidebar-links" aria-label="PWA 导航">
      <router-link to="/" :class="{ 'router-link-active': router.currentRoute.value.name === 'Home' }" active-class="">
        <span class="icon"><Icon icon="tabler:home" width="22" height="22" aria-hidden="true" /></span>
        <span>首页</span>
      </router-link>
      <router-link to="/post">
        <span class="icon"><Icon icon="tabler:pencil-plus" width="22" height="22" aria-hidden="true" /></span>
        <span>发帖</span>
      </router-link>
      <router-link to="/partitions">
        <span class="icon"><Icon icon="tabler:layout-grid" width="22" height="22" aria-hidden="true" /></span>
        <span>分区</span>
      </router-link>
      <router-link to="/course">
        <span class="icon"><Icon icon="tabler:book" width="22" height="22" aria-hidden="true" /></span>
        <span>课程专区</span>
      </router-link>
      <router-link to="/feedback">
        <span class="icon"><Icon icon="tabler:flag" width="22" height="22" aria-hidden="true" /></span>
        <span>反馈</span>
      </router-link>
      <router-link to="/shop">
        <span class="icon"><Icon icon="tabler:shopping-bag" width="22" height="22" aria-hidden="true" /></span>
        <span>闲置</span>
      </router-link>
      <router-link to="/music">
        <span class="icon"><Icon icon="tabler:music" width="22" height="22" aria-hidden="true" /></span>
        <span>音乐</span>
      </router-link>
      <router-link to="/rating">
        <span class="icon"><Icon icon="tabler:star" width="22" height="22" aria-hidden="true" /></span>
        <span>打分</span>
      </router-link>
      <router-link to="/smart-xiaoqiu">
        <span class="icon"><Icon icon="tabler:sparkles" width="22" height="22" aria-hidden="true" /></span>
        <span>小秋<sup class="nav-ai-mark">AI</sup></span>
      </router-link>
      <div class="sidebar-divider" />
      <router-link to="/save">
        <span class="icon"><Icon icon="tabler:bookmark" width="22" height="22" aria-hidden="true" /></span>
        <span>收藏</span>
      </router-link>
      <router-link to="/history">
        <span class="icon"><Icon icon="tabler:history" width="22" height="22" aria-hidden="true" /></span>
        <span>历史</span>
      </router-link>
      <router-link to="/messages">
        <span class="icon-wrapper">
          <Icon icon="tabler:message" class="sidebar-messages-icon" width="22" height="22" aria-hidden="true" />
          <div v-if="unreadNoticeNum + unreadChatNum > 0" class="notice-num">
            {{ unreadNoticeNum + unreadChatNum > 99 ? '99+' : unreadNoticeNum + unreadChatNum }}
          </div>
        </span>
        <span>消息</span>
      </router-link>
      <div class="sidebar-bottom">
        <router-link to="/resume" class="sidebar-link-resume">
          <span class="icon"><Icon icon="tabler:file-cv" class="sidebar-resume-icon" width="22" height="22" aria-hidden="true" /></span>
          <span>简历专区</span>
        </router-link>
        <router-link to="/options">
          <span class="icon user-avatar-icon">
            <img :src="headerAvatarSrc" alt="avatar" @error="onHeaderAvatarError">
          </span>
          <span>{{ userInfo.name }}</span>
        </router-link>
      </div>
    </nav>
  </div>

  <!-- PWA模式下的搜索Header -->
  <div class="site-header pwa-header" :class="{ 'menu-collapsed': !isMenuOpen }">
    <button type="button" class="menu-button" aria-label="收起/展开菜单" @click="toggleMenu">
      <Icon icon="tabler:menu-2" width="22" height="22" aria-hidden="true" />
    </button>
    <button type="button" class="back-button" :disabled="!canGoBack" aria-label="返回" @click="goBack">
      <Icon icon="tabler:arrow-left" width="22" height="22" aria-hidden="true" />
    </button>
    <div class="search-container">
      <form class="search" @submit.prevent="search">
        <label class="search-input-wrap" for="sinfo">
          <input
            id="sinfo"
            ref="sinfo"
            name="sinfo"
            class="search-input"
            @input="onSearchInput"
          >
          <button
            type="button"
            class="search-mode-toggle search-mode-toggle--in-field"
            @click.stop="toggleSearchMode"
          >
            {{ searchModeButtonText }}
          </button>
          <Transition name="hot-query-roll" mode="out-in">
            <span v-if="showRollingPlaceholder" :key="searchPlaceholder" class="rolling-placeholder">
              {{ searchPlaceholder }}
            </span>
          </Transition>
          <button type="submit" class="search-submit" aria-label="搜索">
            <Icon icon="tabler:search" width="19" height="19" aria-hidden="true" />
          </button>
        </label>
      </form>
    </div>
    <ModeButton class="pwa-mode-toggle" />
  </div>
</template>

<style lang="scss" scoped>
/* ===== PWA 侧栏：与常规 PC 侧栏同语言（卡片底 + 胶囊导航项） ===== */
.pwa-sidebar {
  position: fixed;
  top: var(--pc-header-total, calc(2.75rem + 3em));
  left: 0;
  width: 280px;
  height: calc(100vh - var(--pc-header-total, calc(2.75rem + 3em)));
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: var(--color-card);
  border-right: 1px solid var(--color-border);
  z-index: 1998;
  overflow-y: auto;
  overflow-x: hidden;
  transition: transform 0.3s ease;
}

.pwa-sidebar.collapsed {
  transform: translateX(-100%);
}

/* 顶部留白（保留原占位结构） */
.sidebar-header {
  flex-shrink: 0;
  padding: 10px 0 2px;
}

.sidebar-links {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 12px 12px;
  position: relative;
}

/* 胶囊导航项：hover 浅灰底，激活 --accent-soft + --accent */
.sidebar-links a {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
  border-radius: var(--radius-full);
  text-decoration: none;
  color: var(--color-text);
  font-size: 14px;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
  }

  &.router-link-active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;

    .icon {
      color: var(--accent);
    }
  }

  span:last-child {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.sidebar-links a .icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  flex-shrink: 0;
  color: var(--color-text-secondary);
  transition: color 0.15s ease;
}

.sidebar-messages-icon {
  color: inherit;
}

.sidebar-resume-icon {
  color: inherit;
}

.sidebar-links a .icon-wrapper {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary);
  transition: color 0.15s ease;
}

.sidebar-links a.router-link-active .icon-wrapper {
  color: var(--accent);
}

/* 用户头像项 */
.sidebar-links a .user-avatar-icon {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-full);
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    background: var(--color-user-avatar-bg);
  }
}

.sidebar-divider {
  flex-shrink: 0;
  height: 1px;
  background: var(--color-border);
  margin: 6px 14px;
}

.sidebar-bottom {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 6px;
}

/* 未读徽标：点缀红 pill */
.notice-num {
  position: absolute;
  top: -5px;
  right: -7px;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  box-sizing: border-box;
  border-radius: var(--radius-full);
  background: var(--color-unread-bg);
  color: var(--color-unread-text);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  box-shadow: 0 0 0 2px var(--color-card);
}

/* ===== PWA 顶栏：菜单/返回 + 居中胶囊搜索 + 深色模式 ===== */
.site-header.pwa-header {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: var(--layout-nav-h, 2.125rem);
  height: var(--layout-nav-h, 2.125rem);
  box-sizing: border-box;
  padding: 0 12px;
  background: transparent;
  color: var(--color-text);
  width: 100%;
  justify-content: flex-start;
  position: relative;
  z-index: 1999;
}

.site-header.pwa-header .search-container {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  margin-left: 280px;
  transition: margin-left 0.3s ease;
  justify-content: center;
}

.site-header.pwa-header.menu-collapsed .search-container {
  margin-left: 0;
}

.site-header.pwa-header .pwa-mode-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);

  &:hover {
    background: var(--color-hover);
  }
}

/* 圆形图标按钮（菜单 / 返回） */
.menu-button,
.back-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

.back-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

/* 胶囊搜索框（与常规 PC 顶栏同款） */
.site-header.pwa-header .search {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 0;
  max-width: 560px;
}

.site-header.pwa-header .search .search-input-wrap {
  --search-toggle-w: 4.2em;
  flex: 1;
  min-width: 0;
  width: 100%;
  position: relative;
  display: flex;
  align-items: center;
  height: 38px;
  padding: 0 6px 0 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:focus-within {
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.site-header.pwa-header .search .search-input {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 0 calc(var(--search-toggle-w) + 38px) 0 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
  font-size: 14px;
  line-height: 1;

  &::placeholder {
    color: var(--color-text-muted);
  }
}

.site-header.pwa-header .search .search-mode-toggle--in-field {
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
  background: var(--color-hover);
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.1;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: var(--color-active);
  }
}

.site-header.pwa-header .search .rolling-placeholder {
  position: absolute;
  left: 14px;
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

.site-header.pwa-header .search .search-submit {
  position: absolute;
  right: 5px;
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

/* 热词滚动动画 */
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

/* AI 小标识：小秋专属绿，上标形态（与 PcSidebar 一致） */
.nav-ai-mark {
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
</style>
