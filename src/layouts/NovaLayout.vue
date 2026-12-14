<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { exchangeAdminSession } from '@/api/admin'
import IWikiFloatingEntry from '@/components/IWikiFloatingEntry.vue'
import ModeButton from '@/components/ModeButton.vue'
import SearchDialog from '@/components/SearchDialog.vue'
import { useChat } from '@/composables/useChat'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useNoticeStore } from '@/store/noticeStore'
import { useUserStore } from '@/store/userStore'
import { showSnackbar } from '@/utils/snackbar'
import '@/assets/nova.css'

const PostDetailPage = defineAsyncComponent(() => import('@/views/PostDetailView.vue'))

const route = useRoute()
const router = useRouter()
const { userInfo, isLogin } = useUserStore()
const features = useFeatureFlagStore()
const adminStore = useAdminAuthStore()
const { chatNum, connect, disconnect } = useChat()
const { noticeNum, refreshNoticeNum } = useNoticeStore()
const { startPolling, stopPolling, newPostsNotification, hideNotification } = useNewPostsStore()
const unreadTotal = computed(() => Number(chatNum.value || 0) + Number(noticeNum.unreadTotalNum || 0))

const navOpen = ref(false)
const collapsed = ref(false)
const searchOpen = ref(false)
const isPC = ref(window.innerWidth > 768)
let previousOverflow = ''

function syncIsPC() {
  isPC.value = window.innerWidth > 768
  if (isPC.value)
    navOpen.value = false
}

function onNavKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape')
    navOpen.value = false
}

watch(navOpen, (open) => {
  if (open) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  else {
    document.body.style.overflow = previousOverflow
  }
})

watch(() => route.fullPath, () => {
  navOpen.value = false
})

// 沉浸式只用于手机；桌面端始终保留常驻侧栏和顶栏，详情页也是正常页面。
const isImmersive = computed(() => !isPC.value && route.meta.immersive === true)

watch([isPC, collapsed, isImmersive], () => {
  document.body.classList.toggle('nova-sidebar-open', isPC.value && !isImmersive.value)
  document.body.style.setProperty('--nova-sidebar-width', collapsed.value ? '76px' : '248px')
}, { immediate: true })

watch(() => newPostsNotification.updatedAt, (updatedAt) => {
  if (updatedAt <= 0 || !newPostsNotification.isVisible)
    return
  const isHomePage = route.path === '/'
  showSnackbar({
    id: 'new-posts-notification',
    message: `有 ${newPostsNotification.newPostIds.length} 条未查看的新帖子`,
    actionText: isHomePage ? '去查看' : '去首页查看',
    type: 'info',
    position: isPC.value ? 'top' : 'bottom',
    alwaysShow: true,
    onAction: () => {
      hideNotification()
      if (isHomePage)
        void loadHomeRefresh()
      else
        router.push({ path: '/', query: { refresh: Date.now() } })
    },
    onClose: hideNotification,
  })
})

/** 首页已挂载时直接用 query.refresh 触发 HomeView 的既有刷新逻辑。 */
async function loadHomeRefresh() {
  await router.replace({ path: '/', query: { refresh: Date.now() } })
}

provide('isPC', isPC)

const navItems = computed(() => {
  const items = [
    { label: '首页', icon: 'tabler:home', to: '/', exact: true },
    { label: '分区', icon: 'tabler:layout-grid', to: '/partitions' },
    { label: '课程', icon: 'tabler:school', to: '/course' },
    { label: '打分', icon: 'tabler:star', to: '/rating' },
    { label: '小说', icon: 'tabler:book-2', to: '/novel' },
    { label: '排行榜', icon: 'tabler:chart-bar', to: '/ranking' },
  ]
  if (features.isEnabled('xiaoqiu.enabled')) {
    items.push({ label: '小秋', icon: 'tabler:sparkles', to: '/smart-xiaoqiu' })
  }
  if (features.isEnabled('music.enabled')) {
    items.push({ label: '音乐', icon: 'tabler:music', to: '/music' })
  }
  if (features.isEnabled('shop.enabled')) {
    items.push({ label: '商城', icon: 'tabler:shopping-bag', to: '/shop' })
  }
  items.push(
    { label: '简历', icon: 'tabler:file-text', to: '/resume' },
    { label: '工作台', icon: 'tabler:apps', to: '/workbench' },
  )
  return items
})

const mobileItems = computed(() => [
  { label: '首页', icon: 'tabler:home', to: '/', exact: true },
  { label: '分区', icon: 'tabler:layout-grid', to: '/partitions' },
  { label: '发布', icon: 'tabler:plus', to: '/post', center: true },
  { label: '消息', icon: 'tabler:message', to: '/messages' },
  { label: '我的', icon: 'tabler:user', to: '/options' },
])

const isHome = computed(() => route.name === 'Home')
const isLayoutFill = computed(() => route.meta.layoutFill === true)
const showMobileNav = computed(() => !isLayoutFill.value && (!isImmersive.value || route.name === 'Postdetail'))

/** 详情弹层的来源页衬底：与旧布局一致，避免返回时首页重新拉取。 */
const overlayBackground = shallowRef<{ component: unknown, path: string } | null>(null)
watch(() => route.path, (to, from) => {
  if (to.startsWith('/postdetail')) {
    if (!isPC.value)
      return
    if (from && !from.startsWith('/postdetail')) {
      const resolved = router.resolve(from)
      const component = resolved.matched[resolved.matched.length - 1]?.components?.default
      overlayBackground.value = component ? { component, path: from } : null
    }
    else if (!from) {
      overlayBackground.value = null
    }
    return
  }
  if (from?.startsWith('/postdetail'))
    overlayBackground.value = null
}, { immediate: true })

watch(isPC, (pc) => {
  if (!pc)
    overlayBackground.value = null
})
const canAccessAdmin = computed(() => !!adminStore.token.value)
const avatarText = computed(() => userInfo.name.trim().slice(0, 1) || '同')
const brandLogoUrl = `${import.meta.env.BASE_URL}android-chrome-512x512.png`

function isActive(item: { to: string, exact?: boolean }) {
  if (item.exact)
    return route.path === item.to || route.path === `${item.to}/`
  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}

onMounted(() => {
  window.addEventListener('resize', syncIsPC)
  window.addEventListener('keydown', onNavKeydown)
  void features.refresh()
  connect()
  refreshNoticeNum()
  startPolling()
  if (isLogin.value && !adminStore.token.value) {
    exchangeAdminSession()
      .then(session => adminStore.setSession(session.token, session.admin))
      .catch(() => {})
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncIsPC)
  window.removeEventListener('keydown', onNavKeydown)
  document.body.style.overflow = previousOverflow
  document.body.classList.remove('nova-sidebar-open')
  document.body.style.removeProperty('--nova-sidebar-width')
  stopPolling()
  disconnect()
})
</script>

<template>
  <div
    class="nova-shell"
    :class="{
      'nova-shell--nav-open': navOpen,
      'nova-shell--collapsed': collapsed,
      'nova-shell--layout-fill': isLayoutFill,
      'nova-shell--immersive': isImmersive,
    }"
  >
    <button class="nova-mobile-scrim" aria-label="关闭导航" @click="navOpen = false" />

    <aside v-show="!isImmersive" class="nova-sidebar">
      <div class="nova-sidebar__head">
        <RouterLink to="/" class="nova-brand" @click="navOpen = false">
          <span class="nova-brand__mark"><img class="nova-brand__logo" :src="brandLogoUrl" alt="软工集市"></span>
          <span class="nova-brand__name">软工集市</span>
        </RouterLink>
        <button
          class="nova-collapse-btn"
          type="button"
          :aria-label="collapsed ? '展开侧边栏' : '收起侧边栏'"
          :title="collapsed ? '展开侧边栏' : '收起侧边栏'"
          @click="collapsed = !collapsed"
        >
          <Icon :icon="collapsed ? 'tabler:layout-sidebar-right-expand' : 'tabler:layout-sidebar-left-collapse'" width="17" height="17" />
        </button>
        <button
          class="nova-sidebar__close"
          type="button"
          aria-label="关闭导航"
          title="关闭导航"
          @click="navOpen = false"
        >
          <Icon icon="tabler:x" width="20" height="20" />
        </button>
      </div>

      <nav class="nova-nav" aria-label="新版主导航">
        <span class="nova-nav__label">探索集市</span>
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive(item) }"
          :to="item.to"
          :title="item.label"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon :icon="item.icon" width="19" height="19" /></span>
          <span>{{ item.label }}</span>
          <span v-if="item.to === '/smart-xiaoqiu'" class="nova-nav__badge">AI</span>
        </RouterLink>

        <span class="nova-nav__label">个人</span>
        <RouterLink
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive({ to: '/save' }) }"
          to="/save"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:bookmark" width="19" height="19" /></span>
          <span>收藏</span>
        </RouterLink>
        <RouterLink
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive({ to: '/history' }) }"
          to="/history"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:history" width="19" height="19" /></span>
          <span>历史</span>
        </RouterLink>
        <RouterLink
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive({ to: '/feedback' }) }"
          to="/feedback"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:message-report" width="19" height="19" /></span>
          <span>反馈</span>
        </RouterLink>
        <RouterLink
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive({ to: '/messages' }) }"
          to="/messages"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:message" width="19" height="19" /></span>
          <span>消息中心</span>
          <span v-if="unreadTotal" class="nova-nav__badge nova-nav__badge--count">{{ unreadTotal > 99 ? '99+' : unreadTotal }}</span>
        </RouterLink>
        <RouterLink
          class="nova-nav__item"
          :class="{ 'nova-nav__item--active': isActive({ to: '/options' }) }"
          to="/options"
          @click="navOpen = false"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:settings" width="19" height="19" /></span>
          <span>设置</span>
        </RouterLink>
        <RouterLink
          v-if="canAccessAdmin"
          class="nova-nav__item"
          to="/admin"
        >
          <span class="nova-nav__icon"><Icon icon="tabler:shield" width="19" height="19" /></span>
          <span>平台管理</span>
        </RouterLink>
      </nav>

      <div class="nova-sidebar__footer">
        <span class="nova-version-label">Nova 体验版</span>
      </div>
    </aside>

    <div class="nova-main">
      <div class="nova-side-decoration nova-side-decoration--left" aria-hidden="true">
        <span>SSE MARKET</span>
      </div>
      <div class="nova-side-decoration nova-side-decoration--right" aria-hidden="true">
        <span>SSE MARKET</span>
      </div>
      <header v-show="!isImmersive" class="nova-topbar">
        <button class="nova-icon-btn nova-menu-btn" aria-label="打开导航" @click="navOpen = true">
          <Icon icon="tabler:menu-2" width="20" height="20" />
        </button>

        <button class="nova-search" type="button" aria-label="搜索集市" @click="searchOpen = true">
          <Icon icon="tabler:search" width="18" height="18" />
          <span>搜索帖子、课程、同学…</span>
        </button>

        <div class="nova-topbar__actions">
          <RouterLink v-if="canAccessAdmin" class="nova-btn nova-btn--ghost" to="/admin">
            <Icon icon="tabler:shield" width="16" height="16" />
            <span>管理后台</span>
          </RouterLink>
          <RouterLink class="nova-btn nova-btn--publish nova-topbar__publish" to="/post">
            <Icon icon="tabler:plus" width="17" height="17" />
            <span>发布帖子</span>
          </RouterLink>
          <ModeButton class="nova-mode-toggle" />
          <RouterLink
            class="nova-user"
            to="/options"
            :aria-label="isLogin ? '个人设置' : '登录'"
            :title="isLogin ? '进入个人设置' : '登录'"
          >
            <span class="nova-user__avatar">
              <img v-if="userInfo.avatarURL" :src="userInfo.avatarURL" alt="">
              <span v-else>{{ avatarText }}</span>
            </span>
            <span class="nova-user__meta">
              <span class="nova-user__name">{{ isLogin ? userInfo.name : '未登录' }}</span>
            </span>
          </RouterLink>
        </div>
      </header>

      <main
        class="nova-content"
        :class="{
          'nova-content--embedded': !isHome,
          'nova-content--fill': isLayoutFill,
          'nova-content--immersive': isImmersive,
        }"
      >
        <RouterView v-slot="{ Component }">
          <KeepAlive include="ExperienceHomeView,HomeView">
            <component
              :is="overlayBackground?.component ?? Component"
              :key="overlayBackground?.path ?? route.path"
            />
          </KeepAlive>
        </RouterView>
        <PostDetailPage v-if="overlayBackground" />
      </main>
    </div>

    <nav v-show="showMobileNav" class="nova-mobile-nav" aria-label="新版移动导航">
      <template v-for="item in mobileItems" :key="item.to">
        <span v-if="item.center" class="nova-mobile-nav__spacer" />
        <RouterLink
          v-else
          :to="item.to"
          :class="{ 'nova-mobile-nav__item--active': isActive(item) }"
        >
          <Icon :icon="item.icon" width="20" height="20" />
          <span>{{ item.label }}</span>
          <span v-if="item.to === '/messages' && unreadTotal" class="nova-mobile-nav__badge">{{ unreadTotal > 99 ? '99+' : unreadTotal }}</span>
        </RouterLink>
      </template>
    </nav>
    <RouterLink v-show="!isImmersive && !isLayoutFill" class="nova-mobile-publish" to="/post" aria-label="发布帖子">
      <Icon icon="tabler:plus" width="24" height="24" />
    </RouterLink>

    <IWikiFloatingEntry v-if="!isImmersive && !isLayoutFill" />
    <SearchDialog :open="searchOpen" @close="searchOpen = false" />
  </div>
</template>
