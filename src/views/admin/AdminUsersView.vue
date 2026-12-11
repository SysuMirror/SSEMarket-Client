<script setup lang="ts">
import type { AdminUser, MutedUser } from '@/api/admin'
import { computed, onMounted, reactive, ref } from 'vue'
import {
  getMutedUsers,
  muteAdminUser,
  releaseAdminUser,
  searchAdminUsers,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminPagination from '@/components/admin/AdminPagination.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const activeTab = ref<'search' | 'muted'>('search')
const filters = reactive({ name: '', phone: '', idPass: -1 })
const users = ref<AdminUser[]>([])
const mutedUsers = ref<MutedUser[]>([])
const loading = ref(false)
const error = ref('')
const page = ref(1)
const mutedPage = ref(1)
const pageSize = 10
const detailUser = ref<AdminUser | MutedUser | null>(null)
const muteUser = ref<AdminUser | MutedUser | null>(null)
const muteForm = reactive({ days: 7, reason: '' })
const saving = ref(false)
const busyName = ref('')

const pagedUsers = computed(() => users.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const pagedMutedUsers = computed(() => mutedUsers.value.slice((mutedPage.value - 1) * pageSize, mutedPage.value * pageSize))

async function loadUsers() {
  loading.value = true
  error.value = ''
  try {
    const result = await searchAdminUsers(filters)
    users.value = result.data || []
    page.value = 1
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '用户搜索失败'
  }
  finally {
    loading.value = false
  }
}

async function loadMuted() {
  loading.value = true
  error.value = ''
  try {
    const result = await getMutedUsers()
    mutedUsers.value = result.users || []
    mutedPage.value = 1
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '禁言列表加载失败'
  }
  finally {
    loading.value = false
  }
}

function switchTab(tab: 'search' | 'muted') {
  activeTab.value = tab
  error.value = ''
  if (tab === 'muted' && !mutedUsers.value.length)
    void loadMuted()
}

function openMute(user: AdminUser | MutedUser) {
  muteUser.value = user
  Object.assign(muteForm, { days: 7, reason: '' })
}

async function submitMute() {
  if (!muteUser.value || saving.value)
    return
  saving.value = true
  busyName.value = muteUser.value.name
  try {
    if (!await confirmDialog({
      title: '禁言用户',
      message: `确定将「${muteUser.value.name}」禁言 ${muteForm.days} 天吗？`,
      confirmText: '确认禁言',
      danger: true,
    })) {
      return
    }
    await muteAdminUser(muteUser.value.name, muteForm.days, muteForm.reason.trim())
    showMsg('用户已禁言', 'success')
    muteUser.value = null
    await Promise.all([loadUsers(), loadMuted()])
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '禁言失败', 'error')
  }
  finally {
    saving.value = false
    busyName.value = ''
  }
}

async function release(user: AdminUser | MutedUser) {
  if (!await confirmDialog({
    title: '解除禁言',
    message: `确定立即解除「${user.name}」的禁言状态吗？`,
    confirmText: '解除禁言',
  })) {
    return
  }
  busyName.value = user.name
  try {
    await releaseAdminUser(user.name)
    showMsg('已解除禁言', 'success')
    await Promise.all([loadUsers(), loadMuted()])
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '解禁失败', 'error')
  }
  finally {
    busyName.value = ''
  }
}

function formatDate(value?: string) {
  if (!value)
    return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

onMounted(() => {
  void loadUsers()
  void loadMuted()
})
</script>

<template>
  <div>
    <AdminPageHeader
      title="用户管理"
      description="按昵称或手机号搜索用户，查看账号信息并执行禁言、解禁。搜索结果在本地分页。"
    />

    <section class="admin-card">
      <header class="admin-card__header">
        <div class="admin-tabs" role="tablist" aria-label="用户管理视图">
          <button
            type="button"
            class="admin-tab"
            :class="{ 'admin-tab--active': activeTab === 'search' }"
            role="tab"
            :aria-selected="activeTab === 'search'"
            @click="switchTab('search')"
          >
            用户搜索
          </button>
          <button
            type="button"
            class="admin-tab"
            :class="{ 'admin-tab--active': activeTab === 'muted' }"
            role="tab"
            :aria-selected="activeTab === 'muted'"
            @click="switchTab('muted')"
          >
            禁言列表（{{ mutedUsers.length }}）
          </button>
        </div>
      </header>

      <form v-if="activeTab === 'search'" class="admin-toolbar" @submit.prevent="loadUsers">
        <label class="admin-field admin-field--grow">
          <span>昵称</span>
          <input v-model="filters.name" class="admin-input" placeholder="按昵称前缀搜索">
        </label>
        <label class="admin-field">
          <span>手机号</span>
          <input v-model="filters.phone" class="admin-input" placeholder="精确手机号">
        </label>
        <label class="admin-field">
          <span>认证状态</span>
          <select v-model.number="filters.idPass" class="admin-select">
            <option :value="-1">
              全部
            </option>
            <option :value="1">
              已认证
            </option>
            <option :value="0">
              未认证
            </option>
          </select>
        </label>
        <button type="submit" class="admin-btn admin-btn--primary" :disabled="loading">
          搜索
        </button>
      </form>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载用户…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="activeTab === 'search' ? loadUsers() : loadMuted()">
          重试
        </button>
      </div>
      <template v-else-if="activeTab === 'search'">
        <AdminEmptyState v-if="!users.length" title="没有匹配的用户" description="调整昵称、手机号或认证状态后重试。" />
        <template v-else>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th>手机号</th>
                  <th>邮箱</th>
                  <th>违规次数</th>
                  <th class="admin-table__actions">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in pagedUsers" :key="`${user.name}-${user.phone}`">
                  <td class="admin-table__primary">
                    {{ user.name }}
                  </td>
                  <td>{{ user.phone || '—' }}</td>
                  <td>{{ user.email || '—' }}</td>
                  <td class="admin-table__number">
                    {{ user.punishnum ?? 0 }}
                  </td>
                  <td>
                    <div class="admin-table__actions">
                      <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" @click="detailUser = user">
                        详情
                      </button>
                      <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="busyName === user.name" @click="openMute(user)">
                        禁言
                      </button>
                      <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="busyName === user.name" @click="release(user)">
                        解禁
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <AdminPagination :page="page" :size="pageSize" :total="users.length" @change="page = $event" />
        </template>
      </template>
      <template v-else>
        <AdminEmptyState v-if="!mutedUsers.length" title="当前没有禁言用户" description="处于禁言期的用户会显示在这里。" />
        <template v-else>
          <div class="admin-table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th>联系方式</th>
                  <th>禁言至</th>
                  <th>违规次数</th>
                  <th class="admin-table__actions">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in pagedMutedUsers" :key="user.userID">
                  <td>
                    <div class="admin-table__primary">
                      {{ user.name }}
                    </div>
                    <div class="admin-table__muted">
                      ID {{ user.userID }}
                    </div>
                  </td>
                  <td>{{ user.phone || user.email || '—' }}</td>
                  <td>{{ formatDate(user.banend) }}</td>
                  <td>{{ user.punishnum }}</td>
                  <td>
                    <div class="admin-table__actions">
                      <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" @click="detailUser = user">
                        详情
                      </button>
                      <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="busyName === user.name" @click="release(user)">
                        解除禁言
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <AdminPagination :page="mutedPage" :size="pageSize" :total="mutedUsers.length" @change="mutedPage = $event" />
        </template>
      </template>
    </section>

    <AdminModal :open="Boolean(detailUser)" title="用户详情" size="sm" @close="detailUser = null">
      <dl v-if="detailUser" class="admin-detail-grid">
        <div>
          <dt>昵称</dt>
          <dd>{{ detailUser.name }}</dd>
        </div>
        <div>
          <dt>用户 ID</dt>
          <dd>{{ 'userID' in detailUser ? detailUser.userID : '搜索接口未返回' }}</dd>
        </div>
        <div>
          <dt>手机号</dt>
          <dd>{{ detailUser.phone || '—' }}</dd>
        </div>
        <div>
          <dt>邮箱</dt>
          <dd>{{ detailUser.email || '—' }}</dd>
        </div>
        <div>
          <dt>违规次数</dt>
          <dd>{{ detailUser.punishnum ?? 0 }}</dd>
        </div>
        <div v-if="'banend' in detailUser">
          <dt>禁言截止</dt>
          <dd>{{ formatDate(detailUser.banend) }}</dd>
        </div>
      </dl>
    </AdminModal>

    <AdminModal :open="Boolean(muteUser)" title="禁言用户" :subtitle="muteUser?.name" size="sm" @close="muteUser = null">
      <form v-if="muteUser" id="admin-mute-form" class="admin-form-grid" @submit.prevent="submitMute">
        <label class="admin-field">
          <span>禁言天数</span>
          <input v-model.number="muteForm.days" class="admin-input" type="number" min="1" max="3650" required>
        </label>
        <label class="admin-field admin-field--full">
          <span>原因</span>
          <textarea v-model="muteForm.reason" class="admin-textarea" placeholder="可选，记录禁言原因" />
        </label>
      </form>
      <template #footer>
        <button type="button" class="admin-btn admin-btn--secondary" @click="muteUser = null">
          取消
        </button>
        <button type="submit" form="admin-mute-form" class="admin-btn admin-btn--danger" :disabled="saving">
          <LoadingSpinner v-if="saving" :size="15" />
          确认禁言
        </button>
      </template>
    </AdminModal>
  </div>
</template>
