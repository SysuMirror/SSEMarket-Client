<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { adminLogout } from '@/api/admin'
import { confirmDialog } from '@/components/ConfirmDialog'
import { showMsg } from '@/components/MessageBox'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import '@/assets/admin.css'

const route = useRoute()
const router = useRouter()
const { admin, clearSession } = useAdminAuthStore()
const baseUrl = import.meta.env.BASE_URL
const brandLogoUrl = `${import.meta.env.BASE_URL}android-chrome-512x512.png`
const mobileOpen = ref(false)
const loggingOut = ref(false)

const navigation = [
  { path: '/admin/overview', title: '概览', icon: 'tabler:layout-dashboard' },
  { path: '/admin/features', title: '功能开关', icon: 'tabler:flag' },
  { path: '/admin/experiences', title: '新前端体验', icon: 'tabler:sparkles' },
  { path: '/admin/users', title: '用户管理', icon: 'tabler:users' },
  { path: '/admin/posts', title: '帖子管理', icon: 'tabler:files' },
  { path: '/admin/moderation', title: '举报 / 反馈', icon: 'tabler:shield' },
  { path: '/admin/admins', title: '管理员', icon: 'tabler:user-shield' },
  { path: '/admin/keys', title: '邀请码', icon: 'tabler:key' },
  { path: '/admin/voice', title: 'Voice Studio', icon: 'tabler:microphone' },
  { path: '/admin/audit-logs', title: '操作日志', icon: 'tabler:history' },
]

const currentTitle = computed(() => {
  return navigation.find(item => item.path === route.path)?.title || '管理控制台'
})
const adminName = computed(() => admin.value?.name || admin.value?.email || '管理员')
const initial = computed(() => adminName.value.trim().slice(0, 1).toUpperCase() || 'A')

watch(() => route.path, () => {
  mobileOpen.value = false
})

async function logout() {
  if (!await confirmDialog({ title: '退出管理台', message: '退出会同时结束当前 UniSSO 共享会话，确定继续吗？', confirmText: '退出登录', danger: true }))
    return
  loggingOut.value = true
  try {
    await adminLogout()
  }
  catch {
    // 本地退出不依赖管理台接口成功。
  }
  finally {
    clearSession()
    loggingOut.value = false
    showMsg('已退出管理台', 'success')
    await router.replace('/admin/login')
  }
}
</script>

<template>
  <div class="admin-shell">
    <button
      v-if="mobileOpen"
      type="button"
      class="admin-sidebar-overlay"
      aria-label="关闭导航"
      @click="mobileOpen = false"
    />
    <aside class="admin-sidebar" :class="{ 'admin-sidebar--open': mobileOpen }">
      <router-link to="/admin" class="admin-brand">
        <span class="admin-brand-mark"><img :src="brandLogoUrl" alt="软工集市"></span>
        <span>
          SSE Market
          <small>Admin Console</small>
        </span>
      </router-link>
      <nav class="admin-nav" aria-label="管理台导航">
        <router-link
          v-for="item in navigation"
          :key="item.path"
          class="admin-nav__link"
          :to="item.path"
          active-class=""
          exact-active-class="router-link-active"
          :aria-current="item.path === route.path ? 'page' : undefined"
        >
          <Icon :icon="item.icon" width="19" height="19" aria-hidden="true" />
          <span>{{ item.title }}</span>
        </router-link>
      </nav>
      <div class="admin-sidebar__footer">
        <div class="admin-identity">
          <span class="admin-identity__avatar">{{ initial }}</span>
          <span class="admin-identity__text">
            <strong>{{ adminName }}</strong>
            <span>{{ admin?.email || '已认证管理员' }}</span>
          </span>
        </div>
        <button
          type="button"
          class="admin-btn admin-btn--secondary"
          :disabled="loggingOut"
          @click="logout"
        >
          <Icon icon="tabler:logout" width="16" height="16" aria-hidden="true" />
          {{ loggingOut ? '正在退出…' : '退出登录' }}
        </button>
      </div>
    </aside>

    <main class="admin-main">
      <header class="admin-topbar">
        <div class="admin-topbar__title">
          <button
            type="button"
            class="admin-btn admin-btn--ghost admin-btn--icon admin-menu-button"
            aria-label="打开导航"
            @click="mobileOpen = true"
          >
            <Icon icon="tabler:menu-2" width="21" height="21" aria-hidden="true" />
          </button>
          {{ currentTitle }}
        </div>
        <div class="admin-topbar__actions">
          <span class="admin-table__muted admin-topbar__email">{{ admin?.email }}</span>
          <a class="admin-btn admin-btn--ghost admin-btn--sm" :href="baseUrl">
            <Icon icon="tabler:external-link" width="15" height="15" aria-hidden="true" />
            返回站点
          </a>
        </div>
      </header>
      <div class="admin-content">
        <router-view />
      </div>
    </main>
  </div>
</template>
