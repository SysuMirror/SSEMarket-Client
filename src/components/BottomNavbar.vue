<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { handleHomeNavClick } from '@/utils/scrollHome'

const { noticeNum = 0, chatNum = 0 } = defineProps<{
  noticeNum?: number
  chatNum?: number
}>()

const route = useRoute()
const path = computed(() => route.path)

const isHome = computed(() => path.value === '/' || path.value === '/partition' || path.value.startsWith('/partition/'))
const isMessages = computed(() =>
  path.value === '/messages' || path.value === '/notice' || path.value === '/chat',
)
const totalMessageNum = computed(() => (noticeNum || 0) + (chatNum || 0))
const isWorkbench = computed(() => path.value === '/workbench')
const isPost = computed(() => path.value === '/post')
const myRoutes = ['/options', '/save', '/history', '/feedback']
const isMySection = computed(() => myRoutes.some(p => path.value === p || path.value.startsWith(`${p}/`)))

const myMenuVisible = ref(false)
let navResizeObserver: ResizeObserver | undefined

function syncLayoutBottomNavHeight() {
  const nav = document.getElementById('bottomNavBar')
  if (!nav || nav.offsetHeight === 0)
    return

  document.documentElement.style.setProperty('--layout-bottom-nav-h', `${nav.offsetHeight}px`)
}

function toggleMyMenu() {
  myMenuVisible.value = !myMenuVisible.value
}

function closeMyMenu() {
  myMenuVisible.value = false
}

function onHomeNavClick(e: MouseEvent) {
  closeMyMenu()
  handleHomeNavClick(e, route)
}

function onDocClick(e: MouseEvent) {
  const el = e.target as Node
  const root = document.getElementById('bottomNavBar')
  if (myMenuVisible.value && root && !root.contains(el))
    myMenuVisible.value = false
}

watch(() => route.path, () => {
  myMenuVisible.value = false
})

onMounted(() => {
  document.addEventListener('click', onDocClick)
  nextTick(() => {
    const nav = document.getElementById('bottomNavBar')
    if (!nav)
      return

    syncLayoutBottomNavHeight()
    navResizeObserver = new ResizeObserver(syncLayoutBottomNavHeight)
    navResizeObserver.observe(nav)
  })
})
onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  navResizeObserver?.disconnect()
  navResizeObserver = undefined
})
</script>

<template>
  <nav
    id="bottomNavBar"
    class="bottom-nav"
    role="navigation"
    aria-label="主导航"
  >
    <div class="bottom-nav__inner">
      <RouterLink
        class="bottom-nav__item"
        :class="{ 'bottom-nav__item--active': isHome }"
        to="/"
        @click="onHomeNavClick"
      >
        <Icon icon="tabler:home" class="bottom-nav__icon bottom-nav__icon--home" width="22" height="22" aria-hidden="true" />
        <span class="bottom-nav__text">主页</span>
      </RouterLink>

      <RouterLink
        class="bottom-nav__item bottom-nav__item--badge-wrap"
        :class="{ 'bottom-nav__item--active': isMessages }"
        to="/messages"
        @click="closeMyMenu"
      >
        <span class="bottom-nav__icon-slot">
          <span v-if="totalMessageNum > 0" class="bottom-nav__badge">{{ totalMessageNum > 99 ? '99+' : totalMessageNum }}</span>
          <Icon icon="tabler:message" class="bottom-nav__icon bottom-nav__icon--messages" width="22" height="22" aria-hidden="true" />
        </span>
        <span class="bottom-nav__text">消息</span>
      </RouterLink>

      <RouterLink
        class="bottom-nav__item bottom-nav__item--post"
        :class="{ 'bottom-nav__item--active': isPost }"
        to="/post"
        aria-label="发帖"
        @click="closeMyMenu"
      >
        <span class="bottom-nav__post-btn">
          <Icon icon="tabler:plus" width="24" height="24" aria-hidden="true" />
        </span>
        <span class="bottom-nav__text">发帖</span>
      </RouterLink>

      <RouterLink
        class="bottom-nav__item"
        :class="{ 'bottom-nav__item--active': isWorkbench }"
        to="/workbench"
        @click="closeMyMenu"
      >
        <Icon icon="tabler:grid-dots" class="bottom-nav__icon bottom-nav__icon--workbench" width="22" height="22" aria-hidden="true" />
        <span class="bottom-nav__text">工作台</span>
      </RouterLink>

      <div class="bottom-nav__item bottom-nav__item--my" :class="{ 'bottom-nav__item--active': isMySection }">
        <button
          type="button"
          class="bottom-nav__my-trigger"
          :aria-expanded="myMenuVisible"
          aria-haspopup="true"
          aria-label="我的菜单"
          @click.stop="toggleMyMenu"
        >
          <Icon icon="tabler:user" class="bottom-nav__icon bottom-nav__icon--user" width="22" height="22" aria-hidden="true" />
          <span class="bottom-nav__text">我的</span>
        </button>
        <Transition name="bottom-nav-drop" :duration="150">
          <div v-show="myMenuVisible" class="bottom-nav__dropdown" role="menu">
            <RouterLink class="bottom-nav__drop-link" role="menuitem" to="/options" @click="closeMyMenu">
              个人信息
            </RouterLink>
            <RouterLink class="bottom-nav__drop-link" role="menuitem" to="/save" @click="closeMyMenu">
              我的收藏
            </RouterLink>
            <RouterLink class="bottom-nav__drop-link" role="menuitem" to="/history" @click="closeMyMenu">
              发帖历史
            </RouterLink>
            <RouterLink class="bottom-nav__drop-link" role="menuitem" to="/feedback" @click="closeMyMenu">
              反馈
            </RouterLink>
          </div>
        </Transition>
      </div>
    </div>
  </nav>
</template>

<style scoped lang="scss">
/* 移动端底部导航：白底毛玻璃 + 上边框，激活态主色，中央发帖红钮凸起 */
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2000;
  background: var(--color-nav-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-top: 1px solid var(--color-border);
  pointer-events: none;
}

/* 不支持毛玻璃时退化为不透明卡片底 */
@supports not (
  (
    backdrop-filter: blur(1px),
  )
) {
  .bottom-nav {
    background: var(--color-card);
  }
}

.bottom-nav__inner {
  pointer-events: auto;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 2px;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 5px 8px calc(5px + env(safe-area-inset-bottom, 0px));
}

.bottom-nav__item {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding: 4px 2px;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-size: 11px;
  line-height: 1.2;
  -webkit-tap-highlight-color: transparent;
  transition: color 0.15s ease;

  .bottom-nav__text {
    color: var(--color-text-muted);
    transition: color 0.15s ease;
  }

  &:hover .bottom-nav__text {
    color: var(--color-text-secondary);
  }

  /* 激活态：图标与文字转主色，不加底色，向主流移动端底栏看齐 */
  &--active {
    .bottom-nav__icon,
    .bottom-nav__text {
      color: var(--accent);
    }

    .bottom-nav__text {
      font-weight: 600;
    }
  }

  &--badge-wrap {
    position: relative;
  }

  &--post {
    overflow: visible;
  }

  &--my {
    padding: 0;
  }
}

.bottom-nav__icon {
  flex-shrink: 0;
  color: var(--color-text-muted);
  transition: color 0.15s ease;
}

.bottom-nav__item:hover .bottom-nav__icon {
  color: var(--color-text-secondary);
}

.bottom-nav__my-trigger {
  width: 100%;
  height: 100%;
  min-height: 52px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding: 4px 2px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  line-height: 1.2;
  -webkit-tap-highlight-color: transparent;

  .bottom-nav__text {
    color: var(--color-text-muted);
    transition: color 0.15s ease;
  }

  &:hover .bottom-nav__text {
    color: var(--color-text-secondary);
  }
}

/* 「我的」分区激活态（含子页 /options /save 等） */
.bottom-nav__item--active.bottom-nav__item--my .bottom-nav__my-trigger {
  .bottom-nav__icon,
  .bottom-nav__text {
    color: var(--accent);
  }

  .bottom-nav__text {
    font-weight: 600;
  }
}

/* 中央发帖大按钮：全站唯一常驻红色圆钮，垂直凸出于导航条 */
.bottom-nav__post-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  margin-top: -18px;
  border-radius: var(--radius-full);
  color: var(--color-to-post);
  background: var(--color-to-post-bg);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
  transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
}

.bottom-nav__item--post:hover .bottom-nav__post-btn {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.24);
}

.bottom-nav__item--post:active .bottom-nav__post-btn {
  transform: translateY(0) scale(0.97);
}

/* 发帖页激活时红钮微亮，标签跟随点缀红 */
.bottom-nav__item--post.bottom-nav__item--active .bottom-nav__post-btn {
  filter: brightness(1.06);
}

.bottom-nav__item--post.bottom-nav__item--active .bottom-nav__text {
  color: var(--color-to-post-bg);
  font-weight: 600;
}

.bottom-nav__text {
  white-space: nowrap;
}

.bottom-nav__icon-slot {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* 未读徽标：点缀红 pill，描边跟随导航底色 */
.bottom-nav__badge {
  position: absolute;
  top: -6px;
  right: -10px;
  z-index: 2;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  box-sizing: border-box;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  color: var(--color-unread-text);
  background: var(--color-unread-bg);
  border-radius: var(--radius-full);
  box-shadow: 0 0 0 2px var(--color-card);
}

/* 「我的」弹出菜单：卡片底 + 大圆角 + 浮层阴影 */
.bottom-nav__dropdown {
  position: absolute;
  bottom: calc(100% + 10px);
  right: 0;
  left: auto;
  min-width: 148px;
  padding: 6px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-float);
}

.bottom-nav__drop-link {
  display: block;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  text-align: left;
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text);
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
  }

  &.router-link-active {
    color: var(--accent);
    background: var(--accent-soft);
    font-weight: 600;
  }
}

.bottom-nav-drop-enter-active,
.bottom-nav-drop-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}
.bottom-nav-drop-enter-from,
.bottom-nav-drop-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
