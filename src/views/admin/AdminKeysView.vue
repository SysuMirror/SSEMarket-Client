<script setup lang="ts">
import type { AdminCDKey } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import { batchCreateAdminKeys, createAdminKey, getAdminKeys } from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const keys = ref<AdminCDKey[]>([])
const filter = ref('all')
const loading = ref(true)
const error = ref('')
const modalMode = ref<'single' | 'batch'>('single')
const modalOpen = ref(false)
const saving = ref(false)
const form = reactive({ key: '', num: 10 })

async function load() {
  loading.value = true
  error.value = ''
  try {
    const used = filter.value === 'all' ? undefined : filter.value === 'used'
    const result = await getAdminKeys(used)
    keys.value = result.keys || []
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '邀请码加载失败'
  }
  finally {
    loading.value = false
  }
}

function open(mode: 'single' | 'batch') {
  modalMode.value = mode
  Object.assign(form, { key: '', num: 10 })
  error.value = ''
  modalOpen.value = true
}

async function submit() {
  if (saving.value)
    return
  saving.value = true
  error.value = ''
  try {
    if (modalMode.value === 'single')
      await createAdminKey(form.key)
    else
      await batchCreateAdminKeys(form.num)
    modalOpen.value = false
    showMsg(modalMode.value === 'single' ? '邀请码已创建' : '邀请码已批量生成', 'success')
    await load()
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '创建失败'
  }
  finally {
    saving.value = false
  }
}

async function copy(key: AdminCDKey) {
  try {
    await navigator.clipboard.writeText(key.content)
    showMsg('邀请码已复制', 'success')
  }
  catch {
    showMsg('复制失败，请手动选择邀请码', 'warning')
  }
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
      title="邀请码"
      description="创建单个邀请码或批量生成。列表最多返回最近 500 条，可按使用状态筛选。"
    >
      <button type="button" class="admin-btn admin-btn--secondary" @click="open('batch')">
        批量生成
      </button>
      <button type="button" class="admin-btn admin-btn--primary" @click="open('single')">
        新建邀请码
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <label class="admin-field" style="min-width: 160px">
          <span>使用状态</span>
          <select v-model="filter" class="admin-select" @change="load">
            <option value="all">
              全部
            </option>
            <option value="unused">
              未使用
            </option>
            <option value="used">
              已使用
            </option>
          </select>
        </label>
        <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="loading" @click="load">
          刷新
        </button>
      </header>
      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载邀请码…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <AdminEmptyState v-else-if="!keys.length" title="暂无邀请码" description="创建单个或批量生成邀请码。" />
      <div v-else class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>邀请码</th>
              <th>状态</th>
              <th>创建时间</th>
              <th>使用时间</th>
              <th class="admin-table__actions">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="key in keys" :key="key.id">
              <td>
                <code class="admin-code">{{ key.content }}</code>
              </td>
              <td>
                <span class="admin-badge" :class="key.used ? 'admin-badge--neutral' : 'admin-badge--success'">
                  {{ key.used ? '已使用' : '未使用' }}
                </span>
              </td>
              <td class="admin-table__muted">
                {{ formatDate(key.created_time) }}
              </td>
              <td class="admin-table__muted">
                {{ formatDate(key.used_time) }}
              </td>
              <td>
                <div class="admin-table__actions">
                  <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="copy(key)">
                    复制
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AdminModal
      :open="modalOpen"
      :title="modalMode === 'single' ? '新建邀请码' : '批量生成邀请码'"
      :subtitle="modalMode === 'single' ? '留空时由服务端自动生成。' : '单次最多生成 100 个。'"
      size="sm"
      @close="modalOpen = false"
    >
      <form id="admin-key-form" class="admin-form-grid" @submit.prevent="submit">
        <label v-if="modalMode === 'single'" class="admin-field admin-field--full">
          <span>自定义邀请码</span>
          <input v-model="form.key" class="admin-input" maxlength="9" placeholder="留空自动生成，最多 9 位">
        </label>
        <label v-else class="admin-field admin-field--full">
          <span>生成数量</span>
          <input v-model.number="form.num" class="admin-input" type="number" min="1" max="100" required>
        </label>
        <div v-if="error" class="admin-auth-error admin-field--full" role="alert">
          {{ error }}
        </div>
      </form>
      <template #footer>
        <button type="button" class="admin-btn admin-btn--secondary" @click="modalOpen = false">
          取消
        </button>
        <button type="submit" form="admin-key-form" class="admin-btn admin-btn--primary" :disabled="saving">
          <LoadingSpinner v-if="saving" :size="15" />
          {{ modalMode === 'single' ? '创建' : '生成' }}
        </button>
      </template>
    </AdminModal>
  </div>
</template>
