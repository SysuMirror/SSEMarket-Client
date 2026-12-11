<script setup lang="ts">
import type { ExperienceGrant } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import {
  deleteAdminExperience,
  getAdminExperienceGrants,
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
const form = reactive({ userId: '', experience: 'nova', enabled: true, note: '' })

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAdminExperienceGrants()
    grants.value = result.grants || []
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

onMounted(load)
</script>

<template>
  <div>
    <AdminPageHeader
      title="新前端体验"
      description="按用户授权保留版本体验。当前开放 `nova`；授权与全站功能开关相互独立。"
    />

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>授予体验权限</h2>
          <p>相同用户与体验再次提交会更新启用状态和备注</p>
        </div>
      </header>
      <form class="admin-form-grid admin-card__body" @submit.prevent="save">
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
