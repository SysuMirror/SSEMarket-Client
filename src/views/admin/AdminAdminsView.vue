<script setup lang="ts">
import type { AdminProfile } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import {
  addAdminMember,
  deleteAdminMember,
  getAdminMembers,
  setAdminMemberActive,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import { useAdminAuthStore } from '@/store/adminAuthStore'

const { admin: currentAdmin } = useAdminAuthStore()
const admins = ref<AdminProfile[]>([])
const loading = ref(true)
const error = ref('')
const busyId = ref<number | null>(null)
const formOpen = ref(false)
const saving = ref(false)
const form = reactive({ email: '', name: '' })

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAdminMembers()
    admins.value = result.admins || []
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '管理员列表加载失败'
  }
  finally {
    loading.value = false
  }
}

function openAdd() {
  Object.assign(form, { email: '', name: '' })
  error.value = ''
  formOpen.value = true
}

async function add() {
  if (saving.value)
    return
  error.value = ''
  if (!form.email.trim()) {
    error.value = '请填写邮箱'
    return
  }
  saving.value = true
  try {
    await addAdminMember(form.email, form.name)
    formOpen.value = false
    showMsg('管理员已添加', 'success')
    await load()
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '添加失败'
  }
  finally {
    saving.value = false
  }
}

async function toggle(admin: AdminProfile) {
  const next = !admin.is_active
  if (!await confirmDialog({
    title: next ? '启用管理员' : '停用管理员',
    message: `确定${next ? '启用' : '停用'}「${admin.name || admin.email}」的管理台权限吗？`,
    confirmText: next ? '启用' : '停用',
    danger: !next,
  })) {
    return
  }
  busyId.value = admin.id
  try {
    await setAdminMemberActive(admin.id, next)
    showMsg('管理员状态已更新', 'success')
    await load()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '更新失败', 'error')
  }
  finally {
    busyId.value = null
  }
}

async function remove(admin: AdminProfile) {
  if (!await confirmDialog({
    title: '移除管理员',
    message: `确定将「${admin.name || admin.email}」从管理员白名单移除吗？`,
    confirmText: '移除',
    danger: true,
  })) {
    return
  }
  busyId.value = admin.id
  try {
    await deleteAdminMember(admin.id)
    showMsg('管理员已移除', 'success')
    await load()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '移除失败', 'error')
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
      title="管理员"
      description="管理 UniSSO 白名单。新增成员须为学院成员；不能停用或移除自己，也不能移除最后一名启用中的管理员。"
    >
      <button type="button" class="admin-btn admin-btn--primary" @click="openAdd">
        添加管理员
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>白名单成员</h2>
          <p>{{ admins.length }} 名管理员 · {{ admins.filter(item => item.is_active).length }} 名启用</p>
        </div>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="loading" @click="load">
          刷新
        </button>
      </header>
      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载管理员…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <AdminEmptyState v-else-if="!admins.length" title="暂无管理员" />
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>管理员</th>
              <th>账号</th>
              <th>状态</th>
              <th>最近登录</th>
              <th class="admin-table__actions">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="admin in admins" :key="admin.id">
              <td>
                <div class="admin-table__primary">
                  {{ admin.name || admin.email }}
                  <span v-if="admin.id === currentAdmin?.id" class="admin-badge admin-badge--info">当前账号</span>
                </div>
                <div class="admin-table__muted">
                  {{ admin.email }}
                </div>
              </td>
              <td>{{ admin.account || '—' }}</td>
              <td>
                <span class="admin-badge" :class="admin.is_active ? 'admin-badge--success' : 'admin-badge--neutral'">
                  {{ admin.is_active ? '启用中' : '已停用' }}
                </span>
              </td>
              <td class="admin-table__muted">
                {{ admin.last_login_at || '—' }}
              </td>
              <td>
                <div class="admin-table__actions">
                  <button
                    type="button"
                    class="admin-btn admin-btn--secondary admin-btn--sm"
                    :disabled="busyId === admin.id || admin.id === currentAdmin?.id"
                    @click="toggle(admin)"
                  >
                    {{ admin.is_active ? '停用' : '启用' }}
                  </button>
                  <button
                    type="button"
                    class="admin-btn admin-btn--sm admin-btn--danger"
                    :disabled="busyId === admin.id || admin.id === currentAdmin?.id"
                    @click="remove(admin)"
                  >
                    移除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AdminModal :open="formOpen" title="添加管理员" subtitle="仅允许将 UniSSO 学院成员加入管理台白名单。" size="sm" @close="formOpen = false">
      <form id="admin-member-form" class="admin-form-grid" @submit.prevent="add">
        <label class="admin-field admin-field--full">
          <span>邮箱 *</span>
          <input v-model="form.email" class="admin-input" type="email" placeholder="name@example.edu.cn" required>
        </label>
        <label class="admin-field admin-field--full">
          <span>显示名称</span>
          <input v-model="form.name" class="admin-input" placeholder="可选，首次登录时也可回填">
        </label>
        <div v-if="error" class="admin-field--full admin-auth-error" role="alert">
          {{ error }}
        </div>
      </form>
      <template #footer>
        <button type="button" class="admin-btn admin-btn--secondary" @click="formOpen = false">
          取消
        </button>
        <button type="submit" form="admin-member-form" class="admin-btn admin-btn--primary" :disabled="saving">
          <LoadingSpinner v-if="saving" :size="15" />
          添加
        </button>
      </template>
    </AdminModal>
  </div>
</template>
