<script setup lang="ts">
import type { AdminFeedback, AdminSue } from '@/api/admin'
import { computed, onMounted, ref } from 'vue'
import {
  getAdminFeedback,
  getAdminSues,
  markAdminFeedback,
  markSueNoViolation,
  markSueViolation,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminPagination from '@/components/admin/AdminPagination.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const activeTab = ref<'reports' | 'feedback'>('reports')
const sues = ref<AdminSue[]>([])
const feedbacks = ref<AdminFeedback[]>([])
const loading = ref(false)
const error = ref('')
const busyId = ref<string>('')
const page = ref(1)
const feedbackPage = ref(1)
const pageSize = 10

const pagedSues = computed(() => sues.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const pagedFeedback = computed(() => feedbacks.value.slice((feedbackPage.value - 1) * pageSize, feedbackPage.value * pageSize))

async function loadSues() {
  loading.value = true
  error.value = ''
  try {
    sues.value = await getAdminSues()
    page.value = 1
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '举报列表加载失败'
  }
  finally {
    loading.value = false
  }
}

async function loadFeedback() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAdminFeedback()
    feedbacks.value = result.feedbacks || []
    feedbackPage.value = 1
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '反馈列表加载失败'
  }
  finally {
    loading.value = false
  }
}

function switchTab(tab: 'reports' | 'feedback') {
  activeTab.value = tab
  error.value = ''
  if (tab === 'feedback' && !feedbacks.value.length)
    void loadFeedback()
}

async function resolveSue(sue: AdminSue, violation: boolean) {
  if (!await confirmDialog({
    title: violation ? '标记违规并删除' : '标记无违规',
    message: violation
      ? `确定认定举报「${sue.Targettitle}」违规并删除目标内容吗？`
      : `确定标记举报「${sue.Targettitle}」无违规并完成处理吗？`,
    confirmText: violation ? '确认违规' : '确认无违规',
    danger: violation,
  })) {
    return
  }
  busyId.value = `sue-${sue.SueID}`
  try {
    if (violation)
      await markSueViolation(sue.SueID)
    else
      await markSueNoViolation(sue.SueID)
    showMsg('举报已处理', 'success')
    await loadSues()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '处理失败', 'error')
  }
  finally {
    busyId.value = ''
  }
}

async function toggleFeedback(feedback: AdminFeedback) {
  const nextStatus = feedback.Status === 'ok' ? 'wait' : 'ok'
  if (!await confirmDialog({
    title: nextStatus === 'ok' ? '完成反馈处理' : '恢复为待处理',
    message: `确定将反馈 #${feedback.FeedbackID} 标记为${nextStatus === 'ok' ? '已处理' : '待处理'}吗？`,
    confirmText: nextStatus === 'ok' ? '标记已处理' : '恢复待处理',
  })) {
    return
  }
  busyId.value = `feedback-${feedback.FeedbackID}`
  try {
    await markAdminFeedback(feedback.FeedbackID, nextStatus)
    showMsg('反馈状态已更新', 'success')
    await loadFeedback()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '更新失败', 'error')
  }
  finally {
    busyId.value = ''
  }
}

function formatDate(value?: string) {
  if (!value)
    return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

onMounted(loadSues)
</script>

<template>
  <div>
    <AdminPageHeader
      title="举报与反馈"
      description="处理待审核举报和用户反馈。举报接口仅返回待处理项，反馈支持在已处理与待处理之间切换。"
    />

    <section class="admin-card">
      <header class="admin-card__header">
        <div class="admin-tabs" role="tablist" aria-label="内容审核视图">
          <button
            type="button"
            class="admin-tab"
            :class="{ 'admin-tab--active': activeTab === 'reports' }"
            role="tab"
            :aria-selected="activeTab === 'reports'"
            @click="switchTab('reports')"
          >
            待处理举报（{{ sues.length }}）
          </button>
          <button
            type="button"
            class="admin-tab"
            :class="{ 'admin-tab--active': activeTab === 'feedback' }"
            role="tab"
            :aria-selected="activeTab === 'feedback'"
            @click="switchTab('feedback')"
          >
            用户反馈（{{ feedbacks.length }}）
          </button>
        </div>
        <button
          type="button"
          class="admin-btn admin-btn--ghost admin-btn--sm"
          :disabled="loading"
          @click="activeTab === 'reports' ? loadSues() : loadFeedback()"
        >
          刷新
        </button>
      </header>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="activeTab === 'reports' ? loadSues() : loadFeedback()">
          重试
        </button>
      </div>
      <template v-else-if="activeTab === 'reports'">
        <AdminEmptyState v-if="!sues.length" title="暂无待处理举报" description="新的举报会出现在这里。" />
        <template v-else>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>举报对象</th>
                  <th>类型</th>
                  <th>举报原因</th>
                  <th>目标详情</th>
                  <th>提交时间</th>
                  <th class="admin-table__actions">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="sue in pagedSues" :key="sue.SueID">
                  <td>
                    <div class="admin-table__primary">
                      {{ sue.Targettitle || `#${sue.SueID}` }}
                    </div>
                    <div class="admin-table__muted">
                      举报 #{{ sue.SueID }}
                    </div>
                  </td>
                  <td>{{ sue.Targettype }}</td>
                  <td>{{ sue.Reason || '—' }}</td>
                  <td class="admin-table__muted">
                    {{ sue.Targetdetail || '—' }}
                  </td>
                  <td class="admin-table__muted">
                    {{ formatDate(sue.Time) }}
                  </td>
                  <td>
                    <div class="admin-table__actions">
                      <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="busyId === `sue-${sue.SueID}`" @click="resolveSue(sue, false)">
                        无违规
                      </button>
                      <button type="button" class="admin-btn admin-btn--danger admin-btn--sm" :disabled="busyId === `sue-${sue.SueID}`" @click="resolveSue(sue, true)">
                        违规删除
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <AdminPagination :page="page" :size="pageSize" :total="sues.length" @change="page = $event" />
        </template>
      </template>
      <template v-else>
        <AdminEmptyState v-if="!feedbacks.length" title="暂无用户反馈" description="用户提交的反馈会显示在这里。" />
        <template v-else>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>反馈</th>
                  <th>附件</th>
                  <th>状态</th>
                  <th>提交时间</th>
                  <th class="admin-table__actions">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="feedback in pagedFeedback" :key="feedback.FeedbackID">
                  <td>
                    <div class="admin-table__primary">
                      #{{ feedback.FeedbackID }}
                    </div>
                    <div class="admin-table__muted">
                      {{ feedback.Ftext }}
                    </div>
                  </td>
                  <td>
                    <a v-if="feedback.Attachment" :href="feedback.Attachment" target="_blank" rel="noopener noreferrer">查看附件</a>
                    <span v-else>—</span>
                  </td>
                  <td>
                    <span class="admin-badge" :class="feedback.Status === 'ok' ? 'admin-badge--success' : 'admin-badge--warning'">
                      {{ feedback.Status === 'ok' ? '已处理' : '待处理' }}
                    </span>
                  </td>
                  <td class="admin-table__muted">
                    {{ formatDate(feedback.Time) }}
                  </td>
                  <td>
                    <div class="admin-table__actions">
                      <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="busyId === `feedback-${feedback.FeedbackID}`" @click="toggleFeedback(feedback)">
                        {{ feedback.Status === 'ok' ? '恢复待处理' : '标记已处理' }}
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <AdminPagination :page="feedbackPage" :size="pageSize" :total="feedbacks.length" @change="feedbackPage = $event" />
        </template>
      </template>
    </section>
  </div>
</template>
