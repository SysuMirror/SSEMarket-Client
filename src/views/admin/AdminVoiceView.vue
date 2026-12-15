<script setup lang="ts">
import type { AdminVoiceConfig, AdminVoiceTestResult } from '@/api/admin'
import { computed, onMounted, reactive, ref } from 'vue'
import {
  getAdminVoiceConfig,
  testAdminVoiceConnection,
  updateAdminVoiceConfig,
} from '@/api/admin'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

const config = ref<AdminVoiceConfig | null>(null)
const loading = ref(true)
const saving = ref(false)
const testing = ref(false)
const clearing = ref(false)
const error = ref('')
const testResult = ref<AdminVoiceTestResult | null>(null)
const form = reactive({
  enabled: false,
  baseUrl: 'https://tts.ssemarket.cn',
  voiceId: '',
  textLang: 'auto',
  allowedVoiceIds: [] as number[],
  apiKey: '',
})

function applyConfig(next: AdminVoiceConfig) {
  config.value = next
  form.enabled = next.enabled
  form.baseUrl = next.base_url || ''
  form.voiceId = next.voice_id ? String(next.voice_id) : ''
  form.textLang = next.text_lang || 'auto'
  form.allowedVoiceIds = (next.allowed_voice_ids || []).map(Number).filter(id => Number.isInteger(id) && id > 0)
  form.apiKey = ''
}

const availableVoices = computed(() => {
  const items = Array.isArray(config.value?.available_voices) ? config.value.available_voices : []
  return items.map((item) => {
    const raw = item as unknown as Record<string, unknown>
    return {
      id: Number(raw.id ?? raw.voice_id),
      name: String(raw.name ?? ''),
      description: raw.description === undefined ? '' : String(raw.description),
    }
  }).filter(voice => Number.isInteger(voice.id) && voice.id > 0)
})
const allVoicesSelected = computed(() => availableVoices.value.length > 0 && form.allowedVoiceIds.length === availableVoices.value.length)

function selectAllVoices() {
  form.allowedVoiceIds = availableVoices.value.map(voice => voice.id)
}

function clearAllowedVoices() {
  form.allowedVoiceIds = []
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyConfig(await getAdminVoiceConfig())
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : 'Voice Studio 配置加载失败'
  }
  finally {
    loading.value = false
  }
}

async function save() {
  if (saving.value)
    return
  error.value = ''
  if (!form.baseUrl.trim()) {
    error.value = '请填写 Voice Studio Base URL'
    return
  }
  const voiceId = Number(form.voiceId || 0)
  if (!Number.isInteger(voiceId) || voiceId < 0) {
    error.value = 'Voice ID 必须是非负整数'
    return
  }
  if (!await confirmDialog({
    title: '保存 Voice Studio 配置',
    message: `确定保存配置并${form.enabled ? '启用' : '停用'} Voice Studio 语音能力吗？${form.apiKey.trim() ? '本次将更新 API Key。' : 'API Key 保持不变。'}`,
    confirmText: '保存配置',
  })) {
    return
  }
  saving.value = true
  try {
    const next = await updateAdminVoiceConfig({
      enabled: form.enabled,
      base_url: form.baseUrl.trim(),
      voice_id: voiceId,
      text_lang: form.textLang,
      allowed_voice_ids: [...form.allowedVoiceIds],
      ...(form.apiKey.trim() ? { api_key: form.apiKey.trim() } : {}),
    })
    applyConfig(next)
    testResult.value = null
    showMsg('Voice Studio 配置已保存', 'success')
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '配置保存失败'
  }
  finally {
    saving.value = false
  }
}

async function clearKey() {
  if (clearing.value)
    return
  if (!await confirmDialog({
    title: '清除 API Key',
    message: '确定清除服务端保存的 Voice Studio API Key 吗？清除后语音能力将无法连接，直到重新配置。',
    confirmText: '确认清除',
    danger: true,
  })) {
    return
  }
  clearing.value = true
  error.value = ''
  try {
    const next = await updateAdminVoiceConfig({ clear_api_key: true })
    applyConfig(next)
    testResult.value = null
    showMsg('API Key 已清除', 'success')
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '清除失败'
  }
  finally {
    clearing.value = false
  }
}

async function testConnection() {
  if (testing.value)
    return
  error.value = ''
  if (!form.baseUrl.trim()) {
    error.value = '请先填写 Base URL'
    return
  }
  if (!await confirmDialog({
    title: '测试 Voice Studio 连接',
    message: `将使用${form.apiKey.trim() ? '当前填写的新 Key' : '服务端已保存的 Key'}连接 ${form.baseUrl.trim()}。API Key 只提交到 SSE Market 后端，不会写入浏览器存储。`,
    confirmText: '开始测试',
  })) {
    return
  }
  testing.value = true
  testResult.value = null
  try {
    testResult.value = await testAdminVoiceConnection({
      base_url: form.baseUrl.trim(),
      ...(form.apiKey.trim() ? { api_key: form.apiKey.trim() } : {}),
    })
  }
  catch (err) {
    testResult.value = {
      ok: false,
      message: err instanceof Error ? err.message : '连接测试失败',
    }
  }
  finally {
    testing.value = false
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
      title="Voice Studio"
      description="配置站内语音合成服务。API Key 仅保存在服务端，前端只显示是否已配置，永不回显明文。"
    >
      <button type="button" class="admin-btn admin-btn--secondary" :disabled="loading || testing" @click="testConnection">
        <LoadingSpinner v-if="testing" :size="15" />
        {{ testing ? '测试中…' : '测试连接' }}
      </button>
      <button type="button" class="admin-btn admin-btn--primary" :disabled="loading || saving" @click="save">
        <LoadingSpinner v-if="saving" :size="15" />
        {{ saving ? '保存中…' : '保存配置' }}
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>服务配置</h2>
          <p>更新时间：{{ formatDate(config?.updated_at) }}</p>
        </div>
        <div class="admin-table__actions">
          <span class="admin-badge" :class="form.enabled ? 'admin-badge--success' : 'admin-badge--neutral'">
            {{ form.enabled ? '已启用' : '已停用' }}
          </span>
          <span class="admin-badge" :class="config?.configured ? 'admin-badge--success' : 'admin-badge--warning'">
            {{ config?.configured ? '已配置 Key' : '未配置 Key' }}
          </span>
        </div>
      </header>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载 Voice Studio 配置…
      </div>
      <div v-else-if="error && !config" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <form v-else class="admin-card__body admin-form-grid" @submit.prevent="save">
        <label class="admin-checkbox admin-field--full">
          <input v-model="form.enabled" type="checkbox">
          启用 Voice Studio 语音能力
        </label>
        <label class="admin-field admin-field--full">
          <span>Base URL *</span>
          <input v-model="form.baseUrl" class="admin-input" type="url" placeholder="https://tts.ssemarket.cn" required>
        </label>
        <label class="admin-field">
          <span>朗读 / 小秋对话音色（单选）</span>
          <select v-model="form.voiceId" class="admin-select">
            <option value="">未选择（暂停帖子朗读与小秋对话语音）</option>
            <option v-for="voice in availableVoices" :key="voice.id" :value="String(voice.id)">
              {{ voice.name || `音色 #${voice.id}` }} · ID {{ voice.id }}
            </option>
          </select>
          <small class="admin-table__muted">帖子「听帖子」与小秋对话固定使用这一种音色，不再来回切换。</small>
        </label>
        <label class="admin-field">
          <span>文本语言</span>
          <select v-model="form.textLang" class="admin-select">
            <option value="auto">
              自动判别
            </option>
            <option value="zh">
              中英混合
            </option>
            <option value="all_zh">
              纯中文
            </option>
            <option value="all_ja">
              纯日文
            </option>
            <option value="all_yue">
              粤语
            </option>
            <option value="all_ko">
              韩语
            </option>
          </select>
        </label>
        <div class="admin-field admin-field--full">
          <span>音乐合成开放音色（可多选）</span>
          <div class="admin-voice-toolbar">
            <span class="admin-table__muted">已选择 {{ form.allowedVoiceIds.length }} / {{ availableVoices.length }} 个；用户在 AI 音乐合成里可切换这些音色，未选择时不开放音乐合成。建议只勾选已训练翻唱（RVC）模型的音色。</span>
            <div class="admin-table__actions">
              <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="!availableVoices.length || allVoicesSelected" @click="selectAllVoices">
                全选
              </button>
              <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="!form.allowedVoiceIds.length" @click="clearAllowedVoices">
                清空
              </button>
            </div>
          </div>
          <div v-if="availableVoices.length" class="admin-voice-grid">
            <label v-for="voice in availableVoices" :key="voice.id" class="admin-voice-option">
              <input v-model="form.allowedVoiceIds" type="checkbox" :value="voice.id">
              <span>
                <strong>{{ voice.name || `音色 #${voice.id}` }}</strong>
                <small>ID {{ voice.id }}{{ voice.description ? ` · ${voice.description}` : '' }}</small>
              </span>
            </label>
          </div>
          <p v-else class="admin-table__muted">
            暂无可用音色。请先保存并测试 Voice Studio 连接，服务端会返回当前账号可用音色。
          </p>
        </div>
        <label class="admin-field admin-field--full">
          <span>新 API Key</span>
          <input
            v-model="form.apiKey"
            class="admin-input"
            type="password"
            autocomplete="new-password"
            :placeholder="config?.configured ? '已配置；留空保持不变' : '输入 Voice Studio API Key'"
          >
        </label>
        <div class="admin-field--full admin-table__actions" style="justify-content: flex-start">
          <button type="button" class="admin-btn admin-btn--danger admin-btn--sm" :disabled="!config?.configured || clearing" @click="clearKey">
            <LoadingSpinner v-if="clearing" :size="14" />
            清除已保存 Key
          </button>
          <span class="admin-table__muted">明文 Key 不会回显，也不会写入 localStorage。</span>
        </div>
        <div v-if="error" class="admin-auth-error admin-field--full" role="alert">
          {{ error }}
        </div>
      </form>
    </section>

    <section v-if="testResult" class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>连接测试结果</h2>
          <p>{{ testResult.message }}</p>
        </div>
        <span class="admin-badge" :class="testResult.ok ? 'admin-badge--success' : 'admin-badge--danger'">
          {{ testResult.ok ? '连接成功' : '连接失败' }}
        </span>
      </header>
      <dl class="admin-card__body admin-detail-grid">
        <div>
          <dt>账号</dt>
          <dd>{{ testResult.username || '—' }}</dd>
        </div>
        <div>
          <dt>推理状态</dt>
          <dd>{{ testResult.infer_ready === undefined ? '—' : testResult.infer_ready ? '就绪' : '未就绪' }}</dd>
        </div>
        <div v-if="testResult.quota !== undefined" class="admin-field--full">
          <dt>配额</dt>
          <dd class="admin-pre">
            {{ JSON.stringify(testResult.quota, null, 2) }}
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>
