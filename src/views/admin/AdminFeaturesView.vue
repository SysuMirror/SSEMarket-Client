<script setup lang="ts">
import type { FeatureFlag } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import {
  createAdminFeature,
  deleteAdminFeature,
  getAdminFeatures,
  updateAdminFeature,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import { useFeatureFlagStore } from '@/store/featureFlagStore'

const featureFlags = ref<FeatureFlag[]>([])
const loading = ref(true)
const error = ref('')
const editorOpen = ref(false)
const editingKey = ref('')
const saving = ref(false)
const busyKey = ref('')
const form = reactive({ key: '', name: '', description: '', enabled: true })
const publicFeatures = useFeatureFlagStore()

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await getAdminFeatures()
    featureFlags.value = result.features || []
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '功能开关加载失败'
  }
  finally {
    loading.value = false
  }
}

function openCreate() {
  editingKey.value = ''
  Object.assign(form, { key: '', name: '', description: '', enabled: true })
  editorOpen.value = true
}

function openEdit(feature: FeatureFlag) {
  editingKey.value = feature.key
  Object.assign(form, {
    key: feature.key,
    name: feature.name,
    description: feature.description || '',
    enabled: feature.enabled,
  })
  editorOpen.value = true
}

async function refreshPublicFlags() {
  try {
    await publicFeatures.refresh()
  }
  catch {
    // 公开缓存刷新失败不影响管理台操作。
  }
}

async function save() {
  if (saving.value)
    return
  error.value = ''
  const key = form.key.trim()
  if (!key || !form.name.trim()) {
    error.value = '请填写功能标识和名称'
    return
  }
  if (!/^[a-z0-9._-]{1,64}$/.test(key)) {
    error.value = '功能标识仅支持 1–64 位小写字母、数字、点、下划线和连字符'
    return
  }
  if ([...form.name.trim()].length > 128 || [...form.description.trim()].length > 500) {
    error.value = '名称不能超过 128 字，描述不能超过 500 字'
    return
  }
  saving.value = true
  try {
    if (editingKey.value) {
      await updateAdminFeature(editingKey.value, {
        name: form.name.trim(),
        description: form.description.trim(),
        enabled: form.enabled,
      })
    }
    else {
      await createAdminFeature({
        key,
        name: form.name.trim(),
        description: form.description.trim(),
        enabled: form.enabled,
      })
    }
    editorOpen.value = false
    showMsg('功能开关已保存', 'success')
    await Promise.all([load(), refreshPublicFlags()])
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  }
  finally {
    saving.value = false
  }
}

async function toggle(feature: FeatureFlag) {
  if (busyKey.value)
    return
  const next = !feature.enabled
  if (!await confirmDialog({
    title: next ? '启用功能' : '停用功能',
    message: `确定要${next ? '启用' : '停用'}「${feature.name}」吗？${next ? '启用后符合前端灰度条件的用户将立即看到该功能。' : '停用后前端会立即隐藏该功能入口。'}`,
    confirmText: next ? '启用' : '停用',
  })) {
    return
  }
  busyKey.value = feature.key
  try {
    await updateAdminFeature(feature.key, { enabled: next })
    showMsg(`已${next ? '启用' : '停用'}「${feature.name}」`, 'success')
    await Promise.all([load(), refreshPublicFlags()])
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '操作失败', 'error')
  }
  finally {
    busyKey.value = ''
  }
}

async function remove(feature: FeatureFlag) {
  if (!await confirmDialog({
    title: '删除功能',
    message: `确定删除「${feature.name}」（${feature.key}）吗？此操作不可恢复。`,
    confirmText: '删除',
    danger: true,
  })) {
    return
  }
  busyKey.value = feature.key
  try {
    await deleteAdminFeature(feature.key)
    showMsg('功能已删除', 'success')
    await Promise.all([load(), refreshPublicFlags()])
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '删除失败', 'error')
  }
  finally {
    busyKey.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div>
    <AdminPageHeader
      title="功能开关"
      description="以稳定标识管理通用功能能力。停用是全局开关；具体用户灰度由“新前端体验”单独控制。"
    >
      <button type="button" class="admin-btn admin-btn--primary" @click="openCreate">
        新建功能
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>功能列表</h2>
          <p>{{ featureFlags.length }} 个功能 · {{ featureFlags.filter(item => item.enabled).length }} 个启用</p>
        </div>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="loading" @click="load">
          刷新
        </button>
      </header>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载功能开关…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <AdminEmptyState
        v-else-if="!featureFlags.length"
        title="还没有功能开关"
        description="创建后即可通过统一标识控制前端功能暴露。"
      >
        <button type="button" class="admin-btn admin-btn--primary admin-btn--sm" @click="openCreate">
          新建第一个功能
        </button>
      </AdminEmptyState>
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>功能</th>
              <th>标识</th>
              <th>状态</th>
              <th class="admin-table__actions">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="feature in featureFlags" :key="feature.key">
              <td>
                <div class="admin-table__primary">
                  {{ feature.name }}
                </div>
                <div class="admin-table__muted">
                  {{ feature.description || '暂无描述' }}
                </div>
              </td>
              <td>
                <code class="admin-code">{{ feature.key }}</code>
              </td>
              <td>
                <span class="admin-badge" :class="feature.enabled ? 'admin-badge--success' : 'admin-badge--neutral'">
                  {{ feature.enabled ? '已启用' : '已停用' }}
                </span>
              </td>
              <td>
                <div class="admin-table__actions">
                  <button
                    type="button"
                    class="admin-switch"
                    role="switch"
                    :aria-checked="feature.enabled"
                    :aria-label="`${feature.enabled ? '停用' : '启用'}${feature.name}`"
                    :disabled="busyKey === feature.key"
                    @click="toggle(feature)"
                  />
                  <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="openEdit(feature)">
                    编辑
                  </button>
                  <button
                    type="button"
                    class="admin-btn admin-btn--danger admin-btn--sm"
                    :disabled="busyKey === feature.key"
                    @click="remove(feature)"
                  >
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AdminModal
      :open="editorOpen"
      :title="editingKey ? '编辑功能' : '新建功能'"
      subtitle="标识创建后不可修改，建议使用简洁、稳定的小写键名。"
      @close="editorOpen = false"
    >
      <form id="admin-feature-form" class="admin-form-grid" @submit.prevent="save">
        <label class="admin-field">
          <span>功能标识 *</span>
          <input v-model="form.key" class="admin-input" :disabled="Boolean(editingKey)" placeholder="例如 nova_home" required>
        </label>
        <label class="admin-field">
          <span>显示名称 *</span>
          <input v-model="form.name" class="admin-input" placeholder="例如 新版首页" required>
        </label>
        <label class="admin-field admin-field--full">
          <span>描述</span>
          <textarea v-model="form.description" class="admin-textarea" placeholder="说明功能用途、影响范围和灰度方式" />
        </label>
        <label class="admin-field--full admin-checkbox">
          <input v-model="form.enabled" type="checkbox">
          创建/保存后启用此功能
        </label>
        <div v-if="error" class="admin-auth-error admin-field--full" role="alert">
          {{ error }}
        </div>
      </form>
      <template #footer>
        <button type="button" class="admin-btn admin-btn--secondary" @click="editorOpen = false">
          取消
        </button>
        <button type="submit" form="admin-feature-form" class="admin-btn admin-btn--primary" :disabled="saving">
          <LoadingSpinner v-if="saving" :size="15" />
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </template>
    </AdminModal>
  </div>
</template>
