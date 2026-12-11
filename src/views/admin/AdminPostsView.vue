<script setup lang="ts">
import type { AdminPostDetail, AdminPostSummary } from '@/api/admin'
import { onMounted, reactive, ref } from 'vue'
import {
  browseAdminPosts,
  deleteAdminPost,
  getAdminPostDetail,
  pinAdminPost,
  unpinAdminPost,
} from '@/api/admin'
import AdminEmptyState from '@/components/admin/AdminEmptyState.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminPagination from '@/components/admin/AdminPagination.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const filters = reactive({ keyword: '', partition: '', userId: '', postId: '' })
const posts = ref<AdminPostSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)
const error = ref('')
const busyId = ref<number | null>(null)
const detailOpen = ref(false)
const detailLoading = ref(false)
const detail = ref<AdminPostDetail | null>(null)
const detailError = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await browseAdminPosts({
      page: page.value,
      size: pageSize,
      keyword: filters.keyword,
      partition: filters.partition,
      userId: Number(filters.userId) || 0,
      postId: Number(filters.postId) || 0,
    })
    posts.value = result.posts || []
    total.value = Number(result.total || 0)
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '帖子列表加载失败'
  }
  finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

async function showDetail(post: AdminPostSummary) {
  detailOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  detail.value = null
  try {
    detail.value = await getAdminPostDetail(post.postID)
  }
  catch (err) {
    detailError.value = err instanceof Error ? err.message : '帖子详情加载失败'
  }
  finally {
    detailLoading.value = false
  }
}

async function togglePin(post: AdminPostSummary) {
  if (!await confirmDialog({
    title: post.is_pinned ? '取消置顶' : '优质置顶',
    message: post.is_pinned
      ? `确定取消「${post.title}」的置顶吗？`
      : `确定将「${post.title}」设为优质置顶吗？默认保留 30 天，并受全站置顶数量限制。`,
    confirmText: post.is_pinned ? '取消置顶' : '确认置顶',
  })) {
    return
  }
  busyId.value = post.postID
  try {
    if (post.is_pinned)
      await unpinAdminPost(post.postID)
    else
      await pinAdminPost(post.postID)
    showMsg(post.is_pinned ? '已取消置顶' : '已设为优质置顶', 'success')
    await load()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '操作失败', 'error')
  }
  finally {
    busyId.value = null
  }
}

async function remove(post: AdminPostSummary) {
  if (!await confirmDialog({
    title: '删除帖子',
    message: `确定永久删除「${post.title}」（ID ${post.postID}）吗？此操作不可恢复。`,
    confirmText: '永久删除',
    danger: true,
  })) {
    return
  }
  busyId.value = post.postID
  try {
    await deleteAdminPost(post.postID)
    showMsg('帖子已删除', 'success')
    if (posts.value.length === 1 && page.value > 1)
      page.value -= 1
    await load()
  }
  catch (err) {
    showMsg(err instanceof Error ? err.message : '删除失败', 'error')
  }
  finally {
    busyId.value = null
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
      title="帖子管理"
      description="搜索全站帖子，查看完整内容与作者信息，并执行优质置顶、取消置顶或永久删除。"
    >
      <button type="button" class="admin-btn admin-btn--secondary" :disabled="loading" @click="load">
        刷新列表
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <form class="admin-toolbar" @submit.prevent="search">
        <label class="admin-field admin-field--grow">
          <span>关键词</span>
          <input v-model="filters.keyword" class="admin-input" placeholder="标题或正文关键词">
        </label>
        <label class="admin-field">
          <span>分区</span>
          <input v-model="filters.partition" class="admin-input" placeholder="精确分区名">
        </label>
        <label class="admin-field">
          <span>用户 ID</span>
          <input v-model="filters.userId" class="admin-input" type="number" min="1" placeholder="全部">
        </label>
        <label class="admin-field">
          <span>帖子 ID</span>
          <input v-model="filters.postId" class="admin-input" type="number" min="1" placeholder="全部">
        </label>
        <button type="submit" class="admin-btn admin-btn--primary" :disabled="loading">
          搜索
        </button>
      </form>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载帖子…
      </div>
      <div v-else-if="error" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <AdminEmptyState v-else-if="!posts.length" title="没有匹配的帖子" description="调整搜索条件后重试。" />
      <template v-else>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>帖子</th>
                <th>分区</th>
                <th>数据</th>
                <th>状态</th>
                <th>发布时间</th>
                <th class="admin-table__actions">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="post in posts" :key="post.postID">
                <td>
                  <button type="button" class="admin-table__primary admin-btn admin-btn--ghost admin-btn--sm" @click="showDetail(post)">
                    {{ post.title }}
                  </button>
                  <div class="admin-table__muted">
                    #{{ post.postID }} · 用户 {{ post.userID }} · {{ post.excerpt }}
                  </div>
                </td>
                <td>{{ post.partition || '—' }}</td>
                <td class="admin-table__number">
                  {{ post.like_num }} 赞 · {{ post.comment_num }} 评
                </td>
                <td>
                  <span v-if="post.is_pinned" class="admin-badge admin-badge--warning">已置顶</span>
                  <span v-else class="admin-badge admin-badge--neutral">普通</span>
                </td>
                <td class="admin-table__muted">
                  {{ formatDate(post.post_time) }}
                </td>
                <td>
                  <div class="admin-table__actions">
                    <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" @click="showDetail(post)">
                      详情
                    </button>
                    <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="busyId === post.postID" @click="togglePin(post)">
                      {{ post.is_pinned ? '取消置顶' : '置顶' }}
                    </button>
                    <button type="button" class="admin-btn admin-btn--danger admin-btn--sm" :disabled="busyId === post.postID" @click="remove(post)">
                      删除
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

    <AdminModal :open="detailOpen" title="帖子详情" size="lg" @close="detailOpen = false">
      <div v-if="detailLoading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载详情…
      </div>
      <div v-else-if="detailError" class="admin-error" role="alert">
        {{ detailError }}
      </div>
      <template v-else-if="detail">
        <dl class="admin-detail-grid">
          <div class="admin-field--full">
            <dt>标题</dt>
            <dd class="admin-table__primary">
              {{ detail.post.title }}
            </dd>
          </div>
          <div>
            <dt>帖子 ID</dt>
            <dd>{{ detail.post.postID }}</dd>
          </div>
          <div>
            <dt>分区</dt>
            <dd>{{ detail.post.partition || '—' }}</dd>
          </div>
          <div>
            <dt>作者</dt>
            <dd>{{ detail.author.name || `用户 #${detail.author.userID}` }}</dd>
          </div>
          <div>
            <dt>作者 ID</dt>
            <dd>{{ detail.author.userID }}</dd>
          </div>
          <div>
            <dt>发布时间</dt>
            <dd>{{ formatDate(detail.post.post_time) }}</dd>
          </div>
          <div>
            <dt>邮箱</dt>
            <dd>{{ detail.author.email || '—' }}</dd>
          </div>
          <div>
            <dt>手机号</dt>
            <dd>{{ detail.author.phone || '—' }}</dd>
          </div>
          <div class="admin-field--full">
            <dt>正文</dt>
            <dd class="admin-pre">
              {{ detail.post.content }}
            </dd>
          </div>
        </dl>
      </template>
    </AdminModal>
  </div>
</template>
