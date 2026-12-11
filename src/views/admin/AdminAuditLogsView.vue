<script setup lang="ts">
import type { AuditLog } from '@/api/admin'
import { onMounted, ref } from 'vue'
import { getAdminAuditLogs } from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminPagination from '@/components/admin/AdminPagination.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'

const logs = ref<AuditLog[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const loading = ref(false)
const error = ref('')
const selected = ref<AuditLog | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAdminAuditLogs(page.value, pageSize)
    logs.value = result.logs || []
    total.value = Number(result.total || 0)
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '操作日志加载失败'
  }
  finally {
    loading.value = false
  }
}

function changePage(next: number) {
  page.value = next
  void load()
}

function stringValue(value: unknown) {
  if (value === null || value === undefined || value === '')
    return '—'
  if (typeof value === 'object')
    return JSON.stringify(value)
  return String(value)
}

function formatDate(value?: string) {
  if (!value)
    return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

onMounted(load)
</script>

<template>
  <div>
    <AdminPageHeader
      title="操作日志"
      description="追踪管理台关键操作。日志按服务端分页返回，点击“详情”可查看完整记录。"
    >
      <button type="button" class="admin-btn admin-btn--secondary" :disabled="loading" @click="load">
        刷新
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>审计记录</h2>
          <p>共 {{ total }} 条</p>
        </div>
      </header>
      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载操作日志…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <AdminEmptyState v-else-if="!logs.length" title="暂无操作日志" />
      <template v-else>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>管理员</th>
                <th>操作</th>
                <th>目标</th>
                <th>IP</th>
                <th class="admin-table__actions">
                  详情
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in logs" :key="log.id">
                <td class="admin-table__muted">
                  {{ formatDate(log.created_at) }}
                </td>
                <td>
                  <div class="admin-table__primary">
                    {{ log.admin_name || log.admin_email || stringValue(log.admin_id) }}
                  </div>
                  <div v-if="log.admin_email" class="admin-table__muted">
                    {{ log.admin_email }}
                  </div>
                </td>
                <td>
                  <code class="admin-code">{{ stringValue(log.action) }}</code>
                </td>
                <td>
                  <div>{{ stringValue(log.target_type) }}</div>
                  <div class="admin-table__muted">
                    {{ stringValue(log.target_id) }}
                  </div>
                </td>
                <td class="admin-table__muted">
                  {{ log.ip || '—' }}
                </td>
                <td>
                  <div class="admin-table__actions">
                    <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" @click="selected = log">
                      查看
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <AdminPagination :page="page" :size="pageSize" :total="total" :disabled="loading" @change="changePage" />
      </template>
    </section>

    <AdminModal :open="Boolean(selected)" title="日志详情" size="lg" @close="selected = null">
      <pre v-if="selected" class="admin-pre">{{ JSON.stringify(selected, null, 2) }}</pre>
    </AdminModal>
  </div>
</template>
