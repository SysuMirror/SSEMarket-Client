<script setup lang="ts">
import type { AdminXiaoqiuEndpoint, AdminXiaoqiuLLMConfig } from '@/api/admin'
import { computed, onMounted, reactive, ref } from 'vue'
import { getAdminXiaoqiuLLMConfig, updateAdminXiaoqiuLLMConfig } from '@/api/admin'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'

interface EndpointForm {
  name: string
  base_url: string
  model: string
  api_key_env: string
  api_key: string
  extra_body_text: string
}

const config = ref<AdminXiaoqiuLLMConfig | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const endpoints = reactive<EndpointForm[]>([])
const settings = reactive({
  request_timeout_seconds: 60,
  retry_attempts: 3,
  breaker_failure_threshold: 3,
  breaker_cooldown_seconds: 60,
})

const primaryName = computed(() => endpoints[0]?.name || '未配置')

function toForm(endpoint: AdminXiaoqiuEndpoint): EndpointForm {
  return {
    name: endpoint.name,
    base_url: endpoint.base_url,
    model: endpoint.model,
    api_key_env: endpoint.api_key_env || '',
    api_key: '',
    extra_body_text: JSON.stringify(endpoint.extra_body || {}, null, 2),
  }
}

function applyConfig(next: AdminXiaoqiuLLMConfig) {
  config.value = next
  endpoints.splice(0, endpoints.length, ...next.llm.endpoints.map(toForm))
  settings.request_timeout_seconds = next.llm.request_timeout_seconds
  settings.retry_attempts = next.llm.retry_attempts
  settings.breaker_failure_threshold = next.llm.breaker_failure_threshold
  settings.breaker_cooldown_seconds = next.llm.breaker_cooldown_seconds
}

function addEndpoint() {
  if (endpoints.length >= 8)
    return
  endpoints.push({
    name: `fallback-${endpoints.length + 1}`,
    base_url: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    api_key_env: '',
    api_key: '',
    extra_body_text: '{}',
  })
}

function removeEndpoint(index: number) {
  if (endpoints.length <= 1)
    return
  endpoints.splice(index, 1)
}

function moveEndpoint(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= endpoints.length)
    return
  const [item] = endpoints.splice(index, 1)
  endpoints.splice(target, 0, item)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    applyConfig(await getAdminXiaoqiuLLMConfig())
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '小秋模型配置加载失败'
  }
  finally {
    loading.value = false
  }
}

async function save() {
  if (saving.value)
    return
  error.value = ''
  const names = endpoints.map(item => item.name.trim())
  if (names.some(name => !name) || new Set(names).size !== names.length) {
    error.value = '端点名称不能为空且必须唯一'
    return
  }
  let payloadEndpoints: Array<{
    name: string
    base_url: string
    model: string
    api_key_env: string
    api_key?: string
    extra_body: Record<string, unknown>
  }>
  try {
    payloadEndpoints = endpoints.map((endpoint) => {
      let extraBody: Record<string, unknown> = {}
      try {
        const parsed = JSON.parse(endpoint.extra_body_text || '{}')
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
          throw new Error('extra_body 必须是 JSON 对象')
        extraBody = parsed
      }
      catch {
        throw new Error(`端点 ${endpoint.name} 的 extra_body 不是合法 JSON 对象`)
      }
      return {
        name: endpoint.name.trim(),
        base_url: endpoint.base_url.trim(),
        model: endpoint.model.trim(),
        api_key_env: endpoint.api_key_env.trim(),
        ...(endpoint.api_key.trim() ? { api_key: endpoint.api_key.trim() } : {}),
        extra_body: extraBody,
      }
    })
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '端点配置格式错误'
    return
  }
  if (!await confirmDialog({
    title: '保存小秋模型配置',
    message: '保存后会立即重建模型池并热生效，不需要重启小秋。已有对话的后续请求将使用新模型；正在进行中的请求保持原模型直到结束。',
    confirmText: '保存并热生效',
  })) {
    return
  }
  saving.value = true
  try {
    applyConfig(await updateAdminXiaoqiuLLMConfig({
      llm: {
        endpoints: payloadEndpoints,
        ...settings,
      },
    }))
    showMsg('小秋模型配置已保存并热生效', 'success')
  }
  catch (err) {
    error.value = err instanceof Error ? err.message : '配置保存失败'
  }
  finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <AdminPageHeader
      title="小秋模型"
      description="按顺序配置主模型与备用模型。API Key 只保存在小秋服务端，页面永不回显明文；保存后模型池立即热切换。"
    >
      <button type="button" class="admin-btn admin-btn--primary" :disabled="loading || saving" @click="save">
        <LoadingSpinner v-if="saving" :size="15" />
        {{ saving ? '保存中…' : '保存并热生效' }}
      </button>
    </AdminPageHeader>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>模型端点</h2>
          <p>第一个端点为主模型，失败时按顺序回退。当前主模型：{{ primaryName }}</p>
        </div>
        <div class="admin-table__actions">
          <span class="admin-badge admin-badge--success">{{ config?.source === 'admin-override' ? '管理台配置' : '配置文件' }}</span>
          <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" :disabled="loading || endpoints.length >= 8" @click="addEndpoint">
            添加备用模型
          </button>
        </div>
      </header>

      <div v-if="loading" class="admin-loading">
        <LoadingSpinner :size="20" />
        正在加载小秋模型配置…
      </div>
      <div v-else-if="error && !config" class="admin-error" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="admin-btn admin-btn--secondary admin-btn--sm" @click="load">
          重试
        </button>
      </div>
      <div v-else class="admin-card__body admin-xiaoqiu-list">
        <article v-for="(endpoint, index) in endpoints" :key="index" class="admin-xiaoqiu-endpoint">
          <header class="admin-xiaoqiu-endpoint__head">
            <div>
              <span class="admin-badge" :class="index === 0 ? 'admin-badge--success' : 'admin-badge--neutral'">
                {{ index === 0 ? '主模型' : `备用 ${index}` }}
              </span>
              <strong>{{ endpoint.name || '未命名端点' }}</strong>
            </div>
            <div class="admin-table__actions">
              <button type="button" class="admin-btn admin-btn--sm admin-btn--ghost" :disabled="index === 0" @click="moveEndpoint(index, -1)">
                上移
              </button>
              <button type="button" class="admin-btn admin-btn--ghost admin-btn--sm" :disabled="index === endpoints.length - 1" @click="moveEndpoint(index, 1)">
                下移
              </button>
              <button type="button" class="admin-btn admin-btn--sm admin-btn--danger" :disabled="endpoints.length <= 1" @click="removeEndpoint(index)">
                删除
              </button>
            </div>
          </header>
          <div class="admin-form-grid">
            <label class="admin-field">
              <span>端点名称 *</span>
              <input v-model="endpoint.name" class="admin-input" placeholder="例如 qwen4">
            </label>
            <label class="admin-field">
              <span>模型名 *</span>
              <input v-model="endpoint.model" class="admin-input" placeholder="例如 qwen4-35ba3b">
            </label>
            <label class="admin-field admin-field--full">
              <span>Base URL *</span>
              <input v-model="endpoint.base_url" class="admin-input" type="url" placeholder="https://api.ssemarket.cn/v1">
            </label>
            <label class="admin-field">
              <span>API Key 环境变量名</span>
              <input v-model="endpoint.api_key_env" class="admin-input" placeholder="例如 LLM_API_KEY_1；直连 Key 优先">
            </label>
            <label class="admin-field">
              <span>新 API Key</span>
              <input v-model="endpoint.api_key" class="admin-input" type="password" autocomplete="new-password" placeholder="留空保持不变；新端点必填">
            </label>
            <label class="admin-field admin-field--full">
              <span>extra_body（高级，JSON 对象）</span>
              <textarea v-model="endpoint.extra_body_text" class="admin-input admin-xiaoqiu-json" rows="4" spellcheck="false" />
            </label>
          </div>
        </article>
      </div>
    </section>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>超时与熔断</h2>
          <p>熔断器打开后，请求会跳过该端点并尝试下一个模型。</p>
        </div>
      </header>
      <div class="admin-card__body admin-form-grid">
        <label class="admin-field">
          <span>请求超时（秒）</span>
          <input v-model.number="settings.request_timeout_seconds" class="admin-input" type="number" min="5" max="300">
        </label>
        <label class="admin-field">
          <span>单端点重试次数</span>
          <input v-model.number="settings.retry_attempts" class="admin-input" type="number" min="1" max="10">
        </label>
        <label class="admin-field">
          <span>连续失败熔断阈值</span>
          <input v-model.number="settings.breaker_failure_threshold" class="admin-input" type="number" min="1" max="100">
        </label>
        <label class="admin-field">
          <span>熔断冷却（秒）</span>
          <input v-model.number="settings.breaker_cooldown_seconds" class="admin-input" type="number" min="5" max="3600">
        </label>
      </div>
    </section>

    <section class="admin-card">
      <header class="admin-card__header">
        <div>
          <h2>当前运行状态</h2>
          <p>保存成功后会显示新模型链与熔断状态。</p>
        </div>
      </header>
      <div class="admin-card__body admin-xiaoqiu-chain">
        <div v-for="item in config?.chain || []" :key="item.name" class="admin-xiaoqiu-chain__row">
          <strong>{{ item.name }}</strong>
          <span>{{ item.model }}</span>
          <span class="admin-badge" :class="item.breaker === 'open' ? 'admin-badge--warning' : 'admin-badge--success'">
            {{ item.breaker === 'open' ? '已熔断' : '正常' }}
          </span>
        </div>
        <p v-if="!config?.chain?.length" class="admin-table__muted">
          暂无运行状态。
        </p>
      </div>
    </section>

    <div v-if="error" class="admin-auth-error" role="alert">
      {{ error }}
    </div>
  </div>
</template>

<style scoped>
.admin-xiaoqiu-list {
  display: grid;
  gap: 18px;
}

.admin-xiaoqiu-endpoint {
  display: grid;
  gap: 18px;
  padding: 18px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-card);
}

.admin-xiaoqiu-endpoint__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.admin-xiaoqiu-endpoint__head > div:first-child {
  display: flex;
  align-items: center;
  gap: 10px;
}

.admin-xiaoqiu-json {
  min-height: 96px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.admin-xiaoqiu-chain {
  display: grid;
  gap: 10px;
}

.admin-xiaoqiu-chain__row {
  display: grid;
  grid-template-columns: minmax(120px, 1fr) minmax(160px, 2fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-hr);
}

.admin-xiaoqiu-chain__row:last-child {
  border-bottom: 0;
}

@media (max-width: 768px) {
  .admin-xiaoqiu-endpoint__head {
    align-items: flex-start;
    flex-direction: column;
  }

  .admin-xiaoqiu-chain__row {
    grid-template-columns: 1fr auto;
  }

  .admin-xiaoqiu-chain__row > span:nth-child(2) {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}
</style>
