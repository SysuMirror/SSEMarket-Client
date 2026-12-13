<script setup lang="ts">
import type { ExperienceGrant, FrontendApplication } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import {
  deleteAdminExperience,
  getAdminExperienceGrants,
  getAdminFeatures,
  getAdminFrontendApplications,
  reviewAdminFrontendApplication,
  updateAdminFeature,
  upsertAdminExperience,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const grants = ref<ExperienceGrant[]>([])
const loading = ref(true)
const saving = ref(false)
const busyId = ref<number | null>(null)
const error = ref('')
const fullRollout = ref(false)
const rolloutSaving = ref(false)
const form = reactive({ userId: '', experience: 'nova', enabled: true, note: '' })
const applications = ref<FrontendApplication[]>([])
const applicationsLoading = ref(false)
const applicationsError = ref('')
const reviewBusyId = ref<number | null>(null)
const reviewNote = reactive<Record<number, string>>({})

async function loadApplications() {
  applicationsLoading.value = true
  applicationsError.value = ''
  try {
    const result = await getAdminFrontendApplications({ size: 100 })
    applications.value = result.applications || []
  }
  catch (err) {
    applicationsError.value = err instanceof Error ? err.message : '灰度申请加载失败'
  }
  finally {
    applicationsLoading.value = false
  }
}

async function review(application: FrontendApplication, status: 'approved' | 'rejected') {
  if (reviewBusyId.value)
    return
  reviewBusyId.value = application.id
  try {
    await reviewAdminFrontendApplication(application.id, {
      status,
      note: (reviewNote[application.id] || '').trim(),
    })
    showMsg(status === 'approved' ? '已通过并授予 Nova 权限' : '已驳回申请', 'success')
    await Promise.all([loadApplications(), load()])
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '审核失败', 'error')
  }
  finally {
    reviewBusyId.value = null
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [result, featureResult] = await Promise.all([getAdminExperienceGrants(), getAdminFeatures()])
    grants.value = result.grants || []
    fullRollout.value = featureResult.features.some(item => item.key === 'nova.full_rollout' && item.enabled)
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '体验授权加载失败'
  }
  finally {
    loading.value = false
  }
}

async function save() {
  if (saving.value)
    return
  error.value = ''
  const userId = Number(form.userId)
  if (!Number.isInteger(userId) || userId <= 0) {
    error.value = '请输入有效的用户 ID'
    return
  }
  saving.value = true
  try {
    await upsertAdminExperience({
      user_id: userId,
      experience: form.experience,
      enabled: form.enabled,
      note: form.note.trim(),
    })
    form.userId = ''
    form.note = ''
    showMsg('体验授权已保存', 'success')
    await load()
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '授权保存失败'
  }
  finally {
    saving.value = false
  }
}

async function toggleFullRollout() {
  if (rolloutSaving.value)
    return
  const next = !fullRollout.value
  if (!await confirmDialog({
    title: next ? '开启 Nova 全量发版' : '关闭 Nova 全量发版',
    message: next
      ? '开启后所有用户都会进入 Nova 新版和新版小秋，逐用户灰度授权将不再生效。确定继续吗？'
      : '关闭后恢复逐用户灰度，只有被授权的用户和管理员能看到新版。',
    confirmText: next ? '确认全量发布' : '恢复灰度',
    danger: !next,
  })) {
    return
  }
  rolloutSaving.value = true
  error.value = ''
  try {
    await updateAdminFeature('nova.full_rollout', { enabled: next })
    fullRollout.value = next
    showMsg(next ? 'Nova 已全量发布' : 'Nova 已恢复灰度', 'success')
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '全量发版设置失败'
  }
  finally {
    rolloutSaving.value = false
  }
}

async function revoke(grant: ExperienceGrant) {
  if (!await confirmDialog({
    title: '吊销体验权限',
    message: `确定吊销用户 ${grant.user_name || grant.user_email || grant.user_id} 的「${grant.experience}」体验权限吗？`,
    confirmText: '吊销',
    danger: true,
  })) {
    return
  }
  busyId.value = grant.id
  try {
    await deleteAdminExperience(grant.id)
    showMsg('体验权限已吊销', 'success')
    await load()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '吊销失败', 'error')
  }
  finally {
    busyId.value = null
  }
}

onMounted(() => {
  void load()
  void loadApplications()
})
</script>

<template>
  <div>
    <AdminPageHeader
      title="新前端体验"
      description="Nova 新版与新版小秋一起灰度；可逐用户授权，也可一键全量发布。"
    />

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>灰度资格申请</h2>
          <p>用户从个人主页提交的 Nova 新前端申请；通过后自动授予 nova 权限。</p>
        </div>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="applicationsLoading" @click="loadApplications">
          刷新
        </button>
      </header>
      <div v-if="applicationsLoading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载申请…
      </div>
      <div v-else-if="applicationsError" class="admin-error" role="alert">
        {{ applicationsError }}
      </div>
      <AdminEmptyState v-else-if="!applications.length" title="暂无灰度申请" description="用户提交申请后会显示在这里。" />
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>申请人</th>
              <th>理由</th>
              <th>状态</th>
              <th>审核备注</th>
              <th class="admin-table__actions">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="application in applications" :key="application.id">
              <td>
                <div class="admin-table__primary">
                  {{ application.user_name || `用户 #${application.user_id}` }}
                </div>
                <div class="admin-table__muted">
                  ID {{ application.user_id }}{{ application.user_email ? ` · ${application.user_email}` : '' }}
                </div>
              </td>
              <td>{{ application.reason || '—' }}</td>
              <td>
                <span
                  class="admin-badge"
                  :class="application.status === 'approved' ? 'admin-badge--success' : application.status === 'rejected' ? 'admin-badge--neutral' : 'admin-badge--warning'"
                >
                  {{ application.status === 'approved' ? '已通过' : application.status === 'rejected' ? '已驳回' : '待审核' }}
                </span>
              </td>
              <td>
                <input
                  v-if="application.status === 'pending'"
                  v-model="reviewNote[application.id]"
                  class="admin-input"
                  placeholder="可选审核备注"
                >
                <span v-else>{{ application.review_note || '—' }}</span>
              </td>
              <td>
                <div v-if="application.status === 'pending'" class="admin-table__actions">
                  <button
                    type="button"
                    class="admin-btn admin-btn--sm admin-btn--primary"
                    :disabled="reviewBusyId === application.id"
                    @click="review(application, 'approved')"
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    class="admin-btn admin-btn--sm admin-btn--danger"
                    :disabled="reviewBusyId === application.id"
                    @click="review(application, 'rejected')"
                  >
                    驳回
                  </button>
                </div>
                <span v-else class="admin-table__muted">{{ application.reviewed_by || '—' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>全量发版</h2>
          <p>开启后所有用户进入 Nova 新版与新版小秋；关闭后恢复逐用户灰度。</p>
        </div>
        <span class="admin-badge" :class="fullRollout ? 'admin-badge--success' : 'admin-badge--neutral'">
          {{ fullRollout ? '全量模式' : '灰度模式' }}
        </span>
      </header>
      <div class="admin-card__body">
        <label class="admin-checkbox">
          <input type="checkbox" :checked="fullRollout" :disabled="rolloutSaving" @change="toggleFullRollout">
          {{ fullRollout ? '关闭全量发版，恢复灰度' : '开启全量发版' }}
        </label>
      </div>
    </section>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>授予体验权限</h2>
          <p>相同用户与体验再次提交会更新启用状态和备注</p>
        </div>
      </header>
      <form class="admin-card__body admin-form-grid" @submit.prevent="save">
        <label class="admin-field">
          <span>用户 ID *</span>
          <input v-model="form.userId" class="admin-input" type="number" min="1" placeholder="例如 1024" required>
        </label>
        <label class="admin-field">
          <span>体验标识</span>
          <select v-model="form.experience" class="admin-select">
            <option value="nova">
              nova · 新前端体验
            </option>
          </select>
        </label>
        <label class="admin-field admin-field--full">
          <span>授权备注</span>
          <input v-model="form.note" class="admin-input" placeholder="可选，例如内测用户 / 问题反馈">
        </label>
        <label class="admin-field--full admin-checkbox">
          <input v-model="form.enabled" type="checkbox">
          启用该用户的体验权限
        </label>
        <div v-if="error" class="admin-field--full admin-auth-error" role="alert">
          {{ error }}
        </div>
        <div class="admin-field--full">
          <button type="submit" class="admin-btn admin-btn--primary" :disabled="saving">
            <LoadingSpinner v-if="saving" :size="15" />
            {{ saving ? '保存中…' : '保存授权' }}
          </button>
        </div>
      </form>
    </section>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>授权列表</h2>
          <p>{{ grants.length }} 条授权记录</p>
        </div>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="loading" @click="load">
          刷新
        </button>
      </header>
      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载授权…
      </div>
      <div v-else-if="error && !grants.length" class="admin-error" role="alert">
        {{ error }}
      </div>
      <AdminEmptyState v-else-if="!grants.length" title="暂无体验授权" description="通过上方表单按用户 ID 授予 nova 体验。" />
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>用户</th>
              <th>体验</th>
              <th>状态</th>
              <th>备注</th>
              <th>更新时间</th>
              <th class="admin-table__actions">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="grant in grants" :key="grant.id">
              <td>
                <div class="admin-table__primary">
                  {{ grant.user_name || `用户 #${grant.user_id}` }}
                </div>
                <div class="admin-table__muted">
                  ID {{ grant.user_id }}{{ grant.user_email ? ` · ${grant.user_email}` : '' }}
                </div>
              </td>
              <td>
                <code class="admin-code">{{ grant.experience }}</code>
              </td>
              <td>
                <span class="admin-badge" :class="grant.enabled ? 'admin-badge--success' : 'admin-badge--neutral'">
                  {{ grant.enabled ? '已启用' : '已停用' }}
                </span>
              </td>
              <td>{{ grant.note || '—' }}</td>
              <td class="admin-table__muted">
                {{ grant.updated_at || grant.created_at || '—' }}
              </td>
              <td>
                <div class="admin-table__actions">
                  <button
                    type="button"
                    class="admin-btn admin-btn--sm admin-btn--danger"
                    :disabled="busyId === grant.id"
                    @click="revoke(grant)"
                  >
                    吊销
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
