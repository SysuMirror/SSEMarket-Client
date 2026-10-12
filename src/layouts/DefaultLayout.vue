<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  provide,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from 'vue'

import { useRoute, useRouter } from 'vue-router'

import { useChat } from '@/composables/useChat'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useNoticeStore } from '@/store/noticeStore'
import { showSnackbar } from '@/utils/snackbar'

const BottomNavbar = defineAsyncComponent(
  () => import('@/components/BottomNavbar.vue'),
)
const PcTopBar = defineAsyncComponent(
  () => import('@/components/PcTopBar.vue'),
)
const PcSidebar = defineAsyncComponent(
  () => import('@/components/PcSidebar.vue'),
)

const PartitionList = defineAsyncComponent(() => import('@/components/PartitionList.vue'))
const MobileHeader = defineAsyncComponent(() => import('@/components/MobileHeader.vue'))
const PostDetailPage = defineAsyncComponent(() => import('@/views/PostDetailView.vue'))
const route = useRoute()
const router = useRouter()

const { noticeNum, refreshNoticeNum } = useNoticeStore()
const { startPolling, stopPolling, newPostsNotification, hideNotification } = useNewPostsStore()

const { connect, disconnect, chatNum } = useChat()

const windowWidth = ref(window.innerWidth)
const isPC = computed(() => {
  return windowWidth.value > 768
})
provide('isPC', isPC)

/** PC 端帖子详情为覆盖式弹窗：router-view 渲染来源页作背景衬底，
    详情弹窗由布局层覆盖挂载（对齐主流社区的容器生长过渡需要背景内容可见） */
const isPcDetailOverlay = computed(() => isPC.value && route.name === 'Postdetail')

/**
 * 背景衬底只认「SPA 内真实来源页」：进入详情时记录来源路由组件，供弹窗衬底；
 * 离开详情（关闭回源）即清空，杜绝详情组件与遮罩常驻渲染。
 * 直链/刷新进入详情时无来源记录，走干净弹窗（router-view 正常渲染详情）。
 */
const overlayBackground = shallowRef<{ component: unknown, path: string } | null>(null)

watch(() => route.path, (to, from) => {
  if (to.startsWith('/postdetail')) {
    // 移动端详情是普通页面（router-view 正常渲染），无衬底机制
    if (!isPC.value)
      return
    // 进入详情：记录来源页（from 为空=直链刷新，无衬底；from 为详情=详情间跳转，保留原衬底）
    if (from && !from.startsWith('/postdetail')) {
      // children 路由取最深匹配（matched[0] 是 DefaultLayout 自身）
      const resolved = router.resolve(from)
      const comp = resolved.matched[resolved.matched.length - 1]?.components?.default
      overlayBackground.value = comp ? { component: comp, path: from } : null
    }
    else if (!from) {
      overlayBackground.value = null
    }
    return
  }
  // 离开详情（关闭弹窗回源）：清空，卸载弹窗与遮罩
  if (from?.startsWith('/postdetail'))
    overlayBackground.value = null
}, { immediate: true })

// 断点跨越（PC 缩到移动）时清掉 PC 记录的衬底：移动端详情是整页渲染，
// 残留衬底会变成看不见的双份渲染（其轮询定时器照跑）
watch(isPC, (pc) => {
  if (!pc)
    overlayBackground.value = null
})

/** 移动端沉浸页（meta.immersive）：隐藏全局顶栏/底栏，由页面自带头部/操作条 */
const isImmersive = computed(() => !isPC.value && route.meta.immersive === true)

// 同步到 body：全局固定定位层（播放栏等）据此避让左侧边栏（240px）
watchEffect(() => {
  document.body.classList.toggle('site-sidebar-open', isPC.value)
})

// 新增：输入框焦点状态
const isAnyInputFocused = ref(false)
provide('isAnyInputFocused', isAnyInputFocused)

/**
 * 失焦回落防抖（~280ms）：移动端点按"发送"等按钮时，pointerdown 会先让
 * 输入框 blur——若立刻恢复底栏与页底预留，布局在 click 派发前移动，
 * 第一次点击落到按钮原位之外而落空（表现为按钮按灰了但没发送，要点第二次）。
 * 延迟到 click 完成后再恢复；期间再次聚焦（切换输入框）则取消回落。
 */
let inputBlurTimer: ReturnType<typeof setTimeout> | undefined
function markInputFocused() {
  if (inputBlurTimer)
    clearTimeout(inputBlurTimer)
  isAnyInputFocused.value = true
}
function markInputBlurred() {
  if (inputBlurTimer)
    clearTimeout(inputBlurTimer)
  inputBlurTimer = setTimeout(() => {
    isAnyInputFocused.value = false
    inputBlurTimer = undefined
  }, 280)
}

function updateWidth() {
  windowWidth.value = window.innerWidth
}

/** 首页 / 分区流 / 打分区：显示顶部分区横条（含「打分」入口） */
const isHomePage = computed(() => {
  const seg = route.path.split('/').filter(Boolean)[0] ?? ''
  return seg === '' || seg === 'partition' || seg === 'rating'
})

/** 子页占满顶栏与主区域之间剩余高度，禁止整页滚动（如小秋） */
const layoutFill = computed(() => Boolean(route.meta.layoutFill))

onMounted(() => {
  connect()
  refreshNoticeNum()
  window.addEventListener('resize', updateWidth)

  // 导入模块并注册
  import('@/utils/focusHandler').then(({ setupFocusHandlers }) => {
    const _ = setupFocusHandlers(markInputFocused, markInputBlurred)
    // 可选：提供给子组件使用
    // provide('focusCleanup', _);
  })

  // 启动新帖子轮询
  startPolling()
})

onUnmounted(() => {
  window.removeEventListener('resize', updateWidth)

  // 清掉同步到 body 的侧栏状态类：全局常驻的播放栏会据此让位，残留会让无侧栏页面错位
  document.body.classList.remove('site-sidebar-open')

  // 停止新帖子轮询
  stopPolling()
  disconnect()
})

// 监听新帖子通知变化，显示Snackbar
watch(() => newPostsNotification.updatedAt, (updatedAt: number) => {
  if (updatedAt > 0 && newPostsNotification.isVisible) {
    const isCurrentlyOnHomePage = route.path === '/' || route.path === '/partition'

    showSnackbar({
      id: 'new-posts-notification',
      message: `有 ${newPostsNotification.newPostIds.length} 条未查看的新帖子`,
      actionText: isCurrentlyOnHomePage ? '去查看' : '去首页查看',
      type: 'info',
      position: isPC.value ? 'top' : 'bottom',
      alwaysShow: true,
      onAction: () => {
        hideNotification()
        router.push({ path: '/', query: { refresh: Date.now() } })
      },
      onClose: () => {
        hideNotification()
      },
    })
  }
})
</script>

<template>
  <div
    class="root w-full"
    :class="{
      'has-sidebar': isPC,
      'root--immersive': isImmersive,
      'root--layout-fill': layoutFill,
      'root--input-focused': isAnyInputFocused && !isPC,
    }"
  >
    <header v-show="!isImmersive" class="site-header-stack">
      <template v-if="isPC">
        <PcTopBar :unread-chat-num="chatNum" :unread-notice-num="noticeNum.unreadTotalNum" />
      </template>
      <template v-else>
        <MobileHeader v-show="!isImmersive" />
      </template>
    </header>
    <template v-if="isPC">
      <PcSidebar :unread-chat-num="chatNum" :unread-notice-num="noticeNum.unreadTotalNum" />
    </template>
    <template v-if="!isPC">
      <BottomNavbar
        v-show="!isImmersive && !isAnyInputFocused"
        :notice-num="noticeNum.unreadTotalNum"
        :chat-num="chatNum"
      />
    </template>
    <main
      class="app-main w-full flex flex-row p-0"
      :class="{ 'app-main--layout-fill': layoutFill, 'app-main--immersive': isImmersive }"
    >
      <div
        class="content"
        :class="{ 'content--layout-fill': layoutFill }"
      >
        <template v-if="!isPC && isHomePage">
          <PartitionList />
        </template>
        <router-view v-slot="{ Component }">
          <KeepAlive include="HomeView,PartitionView">
            <component :is="overlayBackground?.component ?? Component" :key="overlayBackground?.path ?? route.path" />
          </KeepAlive>
        </router-view>
        <!-- 详情弹窗（仅在有真实来源页衬底时由布局层挂载；直链走 router-view 正常渲染） -->
        <PostDetailPage v-if="overlayBackground" />
      </div>
    </main>
  </div>
</template>

<style lang="scss" scoped>
/* 顶栏高度变量：全端固定导航，主内容用 padding-top 避让。
   高度不再在此覆盖，统一继承 :root 的断点定义（PC 3.5rem / 移动 2.75rem） */
.site-header-stack {
  /* 兼容 PWA 侧栏组件内联样式 */
  --pc-site-top-h: var(--layout-site-top-h);
  --pc-nav-h: var(--layout-nav-h);
  --pc-header-total: var(--layout-header-h);

  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2100;
  width: 100%;
  background: var(--color-nav-bg, rgba(255, 255, 255, 0.92));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  border-bottom: 1px solid var(--color-border, transparent);
}

@supports not (
  (
    backdrop-filter: blur(1px),
  )
) {
  .site-header-stack {
    background: var(--color-card, #fff);
  }
}

/* 二级导航（搜索/链接条）统一高度，避免主内容遮挡计算不准 */
.site-header-stack :deep(.site-header),
.site-header-stack :deep(.pwa-header) {
  flex-shrink: 0;
  min-height: var(--layout-nav-h);
  height: var(--layout-nav-h);
  box-sizing: border-box;
}

/* 主内容区：顶栏下方独立滚动，避免 body 滚动时内容滑入顶栏下方 */
.root {
  display: flex;
  flex-direction: column;
  /* 老系统回退：不支持 dvh 的浏览器（iOS<15.4 等）退到 vh，再由 flex 约束内容 */
  height: 100vh;
  max-height: 100vh;
  overflow: hidden;
  box-sizing: border-box;
}

@supports (height: 100dvh) {
  .root {
    height: 100dvh;
    max-height: 100dvh;
  }
}

.app-main {
  flex: 1 1 auto;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  min-height: 0;
  margin: 0;
  margin-top: var(--layout-header-h);
  height: calc(100dvh - var(--layout-header-h));
  max-height: calc(100dvh - var(--layout-header-h));
  overflow: hidden;
  box-sizing: border-box;
  position: relative;
  z-index: 1;
}

/* 移动端沉浸页（搜索等）：全局顶栏已隐藏，主区回收让位、整高可用 */
.app-main--immersive {
  margin-top: 0;
  height: 100dvh;
  max-height: 100dvh;
}

/* 由 .content 承担纵向滚动；子路由不得 flex-shrink，否则详情页等会被压进视口高度无法滚动 */
.content:not(.content--layout-fill) {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: auto;
  -webkit-overflow-scrolling: touch;
  scroll-padding-top: 12px;
  align-items: stretch;
}

.content:not(.content--layout-fill) > * {
  flex-shrink: 0;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

.content {
  width: 100%;
  padding: 10px 0 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  transition:
    margin-left 0.3s ease,
    width 0.3s ease;
}

@media screen and (min-width: 769px) {
  .content {
    padding: 12px 5% 24px;
  }
}

@media screen and (max-width: 768px) {
  .site-header-stack {
    background: var(--color-card, #fff);
    /* iOS：移动端背景已不透明，backdrop-filter 属纯 GPU 开销，是滚动卡顿主因之一 */
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .app-main:not(.app-main--layout-fill) {
    height: calc(100dvh - var(--layout-header-h));
    max-height: calc(100dvh - var(--layout-header-h));
  }

  /* 输入法聚焦时底栏已隐藏，不再预留底栏高度，避免输入框与键盘之间留白 */
  .root.root--input-focused:not(.root--layout-fill) .app-main:not(.app-main--layout-fill) {
    height: calc(100dvh - var(--layout-header-h));
    max-height: calc(100dvh - var(--layout-header-h));
  }

  .root.root--input-focused.root--layout-fill > .app-main.app-main--layout-fill {
    height: calc(100dvh - var(--layout-header-h));
    max-height: calc(100dvh - var(--layout-header-h));
  }

  .content {
    /* 移动端两侧留白：信息流/广场等常规页统一 12px（满高页有自己的 padding:0 覆盖） */
    padding: 0 12px 16px;
  }

  /* iOS Safari 不把 flex 列滚动容器的 padding-bottom 计入可滚动范围，
     底部内容滚不出底栏遮挡区（安卓 Chrome 正常）；
     改用 ::after 垫片预留底栏高度（真实 flex item 始终计入 scrollHeight）。
     --layout-bottom-nav-h 由 BottomNavbar 用 ResizeObserver 实测 offsetHeight 写入 */
  .content:not(.content--layout-fill)::after {
    content: '';
    display: block;
    flex: 0 0 auto;
    width: 100%;
    height: var(--layout-bottom-nav-h, calc(52px + env(safe-area-inset-bottom, 0px)));
  }

  .root.root--input-focused .content:not(.content--layout-fill)::after {
    height: 0;
  }

  /* 移动端首页分区条 sticky */
  .content > .partition-strip-wrap,
  .content > * > .partition-strip-wrap {
    position: sticky;
    top: 0;
    z-index: 5;
  }
}

/* 常规 PC：左侧边栏 240px，主内容让位 */
@media screen and (min-width: 769px) {
  .root.has-sidebar .content {
    margin-left: 200px;
    width: calc(100% - 200px);
  }
}

@media screen and (max-width: 768px) {
  .root.has-sidebar .content {
    margin-left: 0;
    width: 100%;
  }
}

/* 发帖 / 小秋：主区域不滚动，子页面内部滚动 */
.root.root--layout-fill > .app-main.app-main--layout-fill {
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
  margin-top: var(--layout-header-h);
  height: calc(100dvh - var(--layout-header-h));
  max-height: calc(100dvh - var(--layout-header-h));
}

@media screen and (max-width: 768px) {
  .root.root--layout-fill > .app-main.app-main--layout-fill {
    height: calc(100dvh - var(--layout-header-h));
    max-height: calc(100dvh - var(--layout-header-h));
  }
}

.root.root--layout-fill .content.content--layout-fill {
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  max-width: none;
  padding: 0;
  padding-bottom: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: stretch;

  > :deep(*) {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
  }
}

/* 移动端满高页（私信/小秋/发帖）底栏预留。
   必须放在上面的基础规则之后：此前写在首个 media 块里，被这里的
   padding:0 同特异性后向覆盖，从未生效——满高页底部（含输入栏）
   一直被固定底栏盖住（安卓 69px / iPhone 更多，含安全区） */
@media screen and (max-width: 768px) {
  .root.root--layout-fill .content.content--layout-fill {
    padding-bottom: var(--layout-bottom-nav-h, calc(52px + env(safe-area-inset-bottom, 0px)));
  }

  .root.root--input-focused.root--layout-fill .content.content--layout-fill {
    padding-bottom: 0;
  }
}

/* ---------- 全局音乐播放器避让 ----------
   底栏高度由 PlayerBar 组件经 --music-bar-h 变量自行声明（不可见时为 0px），
   布局只消费变量；普通页与满高页（发帖/私信/小秋）同样生效。
   移动端播放器为悬浮球（overlay），变量恒为 0，不受影响。 */
@media screen and (min-width: 769px) {
  .app-main:not(.app-main--layout-fill) {
    height: calc(100dvh - var(--layout-header-h) - var(--music-bar-h, 0px));
    max-height: calc(100dvh - var(--layout-header-h) - var(--music-bar-h, 0px));
  }

  .root.root--layout-fill > .app-main.app-main--layout-fill {
    height: calc(100dvh - var(--layout-header-h) - var(--music-bar-h, 0px));
    max-height: calc(100dvh - var(--layout-header-h) - var(--music-bar-h, 0px));
  }
}
</style>
