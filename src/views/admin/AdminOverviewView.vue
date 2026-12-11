<script setup lang="ts">
import type { AdminDashboard } from '@/api/admin'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import { getAdminDashboard } from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'

const dashboard = ref<AdminDashboard | null>(null)
const loading = ref(true)
const error = ref('')

interface StatTile {
  key: string
  label: string
  hint: string
  icon?: string
}

const extraStats = [
  { key: 'features_total', label: '功能总数', hint: '通用功能开关' },
  { key: 'features_enabled', label: '启用功能', hint: '当前对外开放' },
  { key: 'nova_grants', label: 'Nova 授权', hint: '已启用的用户体验授权' },
  { key: 'audit_recent', label: '近期操作', hint: '最近 7 天审计记录' },
]

const stats = computed<StatTile[]>(() => {
  if (!dashboard.value)
    return []
  const base = [
    { key: 'users', label: '注册用户', hint: '全站用户账号', icon: 'tabler:users' },
    { key: 'posts', label: '帖子总量', hint: '全站已发布帖子', icon: 'tabler:files' },
    { key: 'keys_unused', label: '可用邀请码', hint: '尚未被使用', icon: 'tabler:key' },
    { key: 'feedback_wait', label: '待处理反馈', hint: '等待运营跟进', icon: 'tabler:message' },
    { key: 'sues', label: '待处理举报', hint: '尚未完成审核', icon: 'tabler:shield' },
  ]
  const extras = extraStats.filter(item => typeof dashboard.value?.[item.key] === 'number')
  return [...base, ...extras]
})

const quickLinks = [
  { to: '/admin/features', title: '功能开关', description: '创建、编辑和灰度功能' },
  { to: '/admin/experiences', title: '新前端体验', description: '管理 nova 用户体验授权' },
  { to: '/admin/posts', title: '帖子管理', description: '搜索、置顶和删除帖子' },
  { to: '/admin/audit-logs', title: '操作日志', description: '追踪管理操作记录' },
]

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    dashboard.value = await getAdminDashboard()
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '概览数据加载失败'
  }
  finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <AdminPageHeader
      title="运营概览"
      description="集中查看社区规模、待处理事项和灰度进度。所有数据均来自独立管理台接口。"
    >
      <button type="button" class="admin-btn admin-btn--secondary" :disabled="loading" @click="load">
        刷新数据
      </button>
    </AdminPageHeader>

    <div v-if="loading" class="admin-card admin-loading">
      <LoadingSpinner :size="22" />
      正在加载概览…
    </div>
    <div v-else-if="error" class="admin-card admin-error" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
        重试
      </button>
    </div>
    <template v-else-if="dashboard">
      <section class="admin-stats-grid" aria-label="核心指标">
        <article v-for="stat in stats" :key="stat.key" class="admin-stat">
          <div class="admin-stat__label">
            <Icon v-if="stat.icon" :icon="stat.icon" width="16" height="16" aria-hidden="true" />
            {{ stat.label }}
          </div>
          <div class="admin-stat__value">
            {{ formatNumber(dashboard[stat.key] ?? 0) }}
          </div>
          <div class="admin-stat__hint">
            {{ stat.hint }}
          </div>
        </article>
      </section>

      <section class="admin-card">
        <header class="admin-card__header">
          <div>
            <h2>常用入口</h2>
            <p>快速进入高频运营任务</p>
          </div>
        </header>
        <div class="admin-card__body admin-quick-grid">
          <router-link v-for="link in quickLinks" :key="link.to" class="admin-quick-link" :to="link.to">
            <div>
              <strong>{{ link.title }}</strong>
              <span>{{ link.description }}</span>
            </div>
            <span aria-hidden="true">→</span>
          </router-link>
        </div>
      </section>
    </template>
    <AdminEmptyState v-else title="暂无概览数据" />
  </div>
</template>
