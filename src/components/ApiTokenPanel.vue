<script setup lang="ts">
import type { APITokenItem, APITokenScope } from '@/api/info/apiToken'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref } from 'vue'
import {
  createAPIToken,
  deleteAPIToken,
  listAPITokens,
  listAPITokenScopes,
  revokeAPIToken,
} from '@/api/info/apiToken'
import { confirmDialog } from '@/components/ConfirmDialog'
import { showMsg } from '@/components/MessageBox'

const scopes = ref<APITokenScope[]>([])
const tokens = ref<APITokenItem[]>([])
const loading = ref(false)
const submitting = ref(false)

// 创建表单
const newName = ref('')
const newScopes = ref<string[]>([])
const justCreatedToken = ref<string | null>(null) // 明文 token 仅展示一次
const justCreatedName = ref<string>('')

// 是否展示明文 token 的弹层
const showCreatedModal = ref(false)

// 是否展示帮助说明弹层
const showHelpModal = ref(false)

const hasNewName = computed(() => newName.value.trim().length > 0)
const hasNewScope = computed(() => newScopes.value.length > 0)
const canSubmit = computed(() => hasNewName.value && hasNewScope.value && !submitting.value)

const MCP_ENDPOINT = 'https://ssemarket.cn/api/auth/mcp'
const PAT_PLACEHOLDER = '<你的 PAT>'

/** 预设给 AI 客户端的快速开始提示词；传入明文 token 时直接填入，否则保留占位符。 */
function buildQuickStartPrompt(token?: string | null) {
  const pat = token || PAT_PLACEHOLDER
  const config = JSON.stringify({
    mcpServers: {
      ssemarket: {
        url: MCP_ENDPOINT,
        headers: { Authorization: `Bearer ${pat}` },
      },
    },
  }, null, 2)
  return `请帮我在本机配置「软工集市（SSE Market）」MCP 服务器，让我可以直接用你搜索和浏览软工集市论坛。

MCP 信息：
- 名称：ssemarket
- 传输方式：Streamable HTTP（无状态，JSON 响应）
- 地址：${MCP_ENDPOINT}
- 鉴权请求头：Authorization: Bearer ${pat}
- 读取工具（PAT 需勾选 forum:read）：forum_search_posts（关键词搜贴）、forum_list_posts（before_id 游标遍历帖子）、forum_get_thread（一次读取帖子正文+评论+楼中楼）、forum_get_post、forum_comments_v2、forum_replies_v2、forum_notifications、forum_me
- 写入工具（PAT 需勾选 forum:write）：forum_publish_v2（发帖/评论/回复）、forum_upload_image、forum_action_status

请根据我正在使用的客户端自动完成配置，不需要我手动改文件：
1. Claude Code：运行
   claude mcp add --transport http ssemarket ${MCP_ENDPOINT} --header "Authorization: Bearer ${pat}"
2. Cursor / Windsurf / Trae 等：在 MCP 配置文件（项目级 .cursor/mcp.json 或用户级 mcp.json）中合并以下配置：
${config}
3. Claude Desktop：在 claude_desktop_config.json 的 mcpServers 中合并同样的配置。
4. 其他客户端：按该客户端的 MCP Streamable HTTP 配置方式写入以上地址和请求头。

配置完成后请调用 tools/list 或 forum_me 验证连接是否成功，并告诉我结果；如果需要重启客户端才能生效，请提醒我。
注意：不要把 PAT 写入任何会提交到 Git 的文件，也不要在回复中完整打印 PAT。`
}

// 页面内展示的提示词始终用占位符，避免明文 token 残留在关闭弹窗后的 DOM 中；
// 创建成功弹窗里的复制按钮会显式传入 justCreatedToken 生成带 token 的版本。
const quickStartPrompt = computed(() => buildQuickStartPrompt())

async function copyText(text: string, okMsg: string) {
  try {
    await navigator.clipboard.writeText(text)
    showMsg(okMsg)
  }
  catch {
    showMsg('复制失败，请手动选择文本复制')
  }
}

async function copyQuickStartPrompt(token?: string | null) {
  await copyText(buildQuickStartPrompt(token), token ? '已复制带 token 的提示词，粘贴给 AI 即可自动配置' : '已复制提示词，粘贴给 AI 即可自动配置')
}

async function loadScopes() {
  const list = await listAPITokenScopes()
  scopes.value = list || []
}

async function loadTokens() {
  loading.value = true
  try {
    const page = await listAPITokens(1, 50)
    if (page)
      tokens.value = page.records || []
  }
  catch (e: any) {
    showMsg(e?.message || '加载 token 列表失败')
  }
  finally {
    loading.value = false
  }
}

async function reloadAll() {
  await Promise.all([loadScopes(), loadTokens()])
}

function toggleScope(name: string) {
  const idx = newScopes.value.indexOf(name)
  if (idx >= 0)
    newScopes.value.splice(idx, 1)
  else
    newScopes.value.push(name)
}

async function handleCreate() {
  const name = newName.value.trim()
  if (!name) {
    showMsg('请填写 token 名称')
    return
  }
  if (newScopes.value.length === 0) {
    showMsg('至少选择一个权限范围')
    return
  }
  submitting.value = true
  try {
    const result = await createAPIToken(name, [...newScopes.value])
    if (!result)
      return
    justCreatedToken.value = result.token
    justCreatedName.value = result.name
    showCreatedModal.value = true
    // 重置表单
    newName.value = ''
    newScopes.value = []
    await loadTokens()
  }
  catch (e: any) {
    showMsg(e?.message || '创建失败')
  }
  finally {
    submitting.value = false
  }
}

async function handleRevoke(item: APITokenItem) {
  if (!await confirmDialog({
    title: '吊销 token',
    message: `确定吊销 token「${item.name}」吗？此操作不可恢复。`,
    confirmText: '吊销',
    danger: true,
  }))
    return
  try {
    const ok = await revokeAPIToken(item.token_id)
    if (ok) {
      showMsg('已吊销')
      await loadTokens()
    }
  }
  catch (e: any) {
    showMsg(e?.message || '吊销失败')
  }
}

async function handleDelete(item: APITokenItem) {
  if (!await confirmDialog({
    title: '删除记录',
    message: `确定彻底删除已吊销的 token「${item.name}」吗？删除后该记录将不再显示。`,
    confirmText: '删除',
    danger: true,
  }))
    return
  try {
    const ok = await deleteAPIToken(item.token_id)
    if (ok) {
      showMsg('已删除')
      await loadTokens()
    }
  }
  catch (e: any) {
    showMsg(e?.message || '删除失败')
  }
}

async function copyToken() {
  if (!justCreatedToken.value)
    return
  await copyText(justCreatedToken.value, '已复制到剪贴板')
}

function closeCreatedModal() {
  showCreatedModal.value = false
  justCreatedToken.value = null
  justCreatedName.value = ''
}

function scopesOf(item: APITokenItem): string[] {
  if (!item.scopes)
    return []
  return item.scopes.split(',').map(s => s.trim()).filter(Boolean)
}

function scopeDescription(name: string): string {
  const found = scopes.value.find(s => s.name === name)
  return found?.description || name
}

function formatTime(s: string | null): string {
  if (!s)
    return '从未使用'
  try {
    const d = new Date(s)
    if (Number.isNaN(d.getTime()))
      return s
    return d.toLocaleString('zh-CN', { hour12: false })
  }
  catch {
    return s
  }
}

onMounted(() => {
  void reloadAll()
})
</script>

<template>
  <section class="pat-panel" aria-label="个人访问令牌">
    <header class="pat-panel__head">
      <div class="pat-panel__title-row">
        <Icon icon="tabler:key" class="pat-panel__title-icon" width="20" height="20" aria-hidden="true" />
        <h2 class="pat-panel__title">
          个人访问令牌（PAT）
        </h2>
        <button
          type="button"
          class="pat-help-btn"
          aria-label="查看调用说明"
          @click="showHelpModal = true"
        >
          <Icon icon="tabler:help-circle" width="18" height="18" aria-hidden="true" />
        </button>
      </div>
      <p class="pat-panel__subtitle">
        用于 MCP 等对外调用。明文 token 仅在创建时显示一次，请立即复制保存。
      </p>
    </header>

    <!-- AI 快速开始 -->
    <div class="pat-quickstart">
      <div class="pat-quickstart__head">
        <div class="pat-quickstart__title-row">
          <Icon icon="tabler:robot" width="18" height="18" class="pat-quickstart__icon" aria-hidden="true" />
          <h3 class="pat-quickstart__title">
            AI 快速开始
          </h3>
        </div>
        <button
          type="button"
          class="pat-btn pat-btn--primary pat-btn--small"
          @click="copyQuickStartPrompt()"
        >
          <Icon icon="tabler:copy" width="15" height="15" aria-hidden="true" />
          复制提示词
        </button>
      </div>
      <p class="pat-quickstart__desc">
        先创建一个带 <code class="pat-help__inline-code">forum:read</code>（可选 <code class="pat-help__inline-code">forum:write</code>）的 token，
        把提示词里的 <code class="pat-help__inline-code">&lt;你的 PAT&gt;</code> 替换成你的 token，然后整段发给 Claude Code / Cursor / Claude Desktop 等 AI 客户端，它就会自动帮你配好软工集市 MCP。
      </p>
      <pre class="pat-quickstart__prompt">{{ quickStartPrompt }}</pre>
      <p class="pat-quickstart__hint">
        创建 token 成功后，弹窗里可以一键复制已填入 token 的提示词。
      </p>
    </div>

    <!-- 创建表单 -->
    <div class="pat-create">
      <label class="pat-field">
        <span class="pat-field__label">名称</span>
        <input
          v-model="newName"
          type="text"
          class="pat-input"
          placeholder="如 Claude Desktop"
          maxlength="64"
        >
      </label>

      <div class="pat-field">
        <span class="pat-field__label">权限范围（多选）</span>
        <div class="pat-scope-list">
          <button
            v-for="s in scopes"
            :key="s.name"
            type="button"
            class="pat-scope-chip"
            :class="{ 'pat-scope-chip--on': newScopes.includes(s.name) }"
            @click="toggleScope(s.name)"
          >
            <Icon
              :icon="newScopes.includes(s.name) ? 'tabler:check' : 'tabler:plus'"
              width="14"
              height="14"
              aria-hidden="true"
            />
            <span class="pat-scope-chip__name">{{ s.name }}</span>
            <span class="pat-scope-chip__desc">{{ s.description }}</span>
          </button>
          <p v-if="scopes.length === 0 && !loading" class="pat-empty-hint">
            暂无可用 scope，请稍后再试
          </p>
        </div>
      </div>

      <button
        type="button"
        class="pat-btn pat-btn--primary"
        :disabled="!canSubmit"
        @click="handleCreate"
      >
        <Icon icon="tabler:plus" width="18" height="18" aria-hidden="true" />
        创建 token
      </button>
    </div>

    <!-- 已有 token 列表 -->
    <div class="pat-list">
      <p class="pat-overline">
        已有 token（{{ tokens.length }}）
      </p>

      <p v-if="loading && tokens.length === 0" class="pat-empty-hint">
        加载中…
      </p>
      <p v-else-if="!loading && tokens.length === 0" class="pat-empty-hint">
        暂无 token
      </p>

      <article
        v-for="t in tokens"
        :key="t.token_id"
        class="pat-item"
        :class="{ 'pat-item--inactive': !t.is_active }"
      >
        <div class="pat-item__head">
          <div class="pat-item__name-wrap">
            <span class="pat-item__name">{{ t.name }}</span>
            <span v-if="!t.is_active" class="pat-item__badge pat-item__badge--muted">已吊销</span>
            <span v-else class="pat-item__badge pat-item__badge--ok">活跃</span>
          </div>
          <span class="pat-item__prefix">{{ t.prefix }}…</span>
        </div>
        <div class="pat-item__scopes">
          <span
            v-for="sc in scopesOf(t)"
            :key="sc"
            class="pat-item__scope"
            :title="scopeDescription(sc)"
          >
            {{ sc }}
          </span>
        </div>
        <div class="pat-item__meta">
          <span class="pat-item__meta-item">
            <Icon icon="tabler:clock" width="13" height="13" aria-hidden="true" />
            创建：{{ formatTime(t.created_at) }}
          </span>
          <span class="pat-item__meta-item">
            <Icon icon="tabler:activity" width="13" height="13" aria-hidden="true" />
            最近使用：{{ formatTime(t.last_used_at) }}
          </span>
        </div>
        <button
          v-if="t.is_active"
          type="button"
          class="pat-btn pat-btn--danger pat-btn--small"
          @click="handleRevoke(t)"
        >
          <Icon icon="tabler:trash" width="15" height="15" aria-hidden="true" />
          吊销
        </button>
        <button
          v-else
          type="button"
          class="pat-btn pat-btn--small pat-btn--ghost"
          @click="handleDelete(t)"
        >
          <Icon icon="tabler:trash-x" width="15" height="15" aria-hidden="true" />
          删除记录
        </button>
      </article>
    </div>

    <!-- 创建成功弹层 -->
    <div
      v-if="showCreatedModal"
      class="pat-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pat-modal-title"
      @click.self="closeCreatedModal"
    >
      <div class="pat-modal__box">
        <header class="pat-modal__head">
          <div class="pat-modal__title-row">
            <Icon icon="tabler:circle-check" width="22" height="22" aria-hidden="true" />
            <h3 id="pat-modal-title" class="pat-modal__title">
              token「{{ justCreatedName }}」已创建
            </h3>
          </div>
          <button type="button" class="pat-modal__close" aria-label="关闭" @click="closeCreatedModal">
            <Icon icon="tabler:x" width="18" height="18" aria-hidden="true" />
          </button>
        </header>
        <p class="pat-modal__warn">
          明文 token 仅此一次显示，关闭后无法再次查看。请立即复制保存。
        </p>
        <div class="pat-modal__token-box">
          <code class="pat-modal__token">{{ justCreatedToken }}</code>
          <button type="button" class="pat-btn pat-btn--small pat-btn--secondary" @click="copyToken">
            <Icon icon="tabler:copy" width="15" height="15" aria-hidden="true" />
            复制
          </button>
        </div>
        <div class="pat-modal__footer pat-modal__footer--split">
          <button type="button" class="pat-btn pat-btn--secondary pat-btn--small" @click="copyQuickStartPrompt(justCreatedToken)">
            <Icon icon="tabler:robot" width="15" height="15" aria-hidden="true" />
            复制 AI 快速开始提示词
          </button>
          <button type="button" class="pat-btn pat-btn--primary" @click="closeCreatedModal">
            我已保存
          </button>
        </div>
      </div>
    </div>

    <!-- 帮助说明弹层 -->
    <div
      v-if="showHelpModal"
      class="pat-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pat-help-title"
      @click.self="showHelpModal = false"
    >
      <div class="pat-modal__box pat-modal__box--wide">
        <header class="pat-modal__head">
          <div class="pat-modal__title-row">
            <Icon icon="tabler:help-circle" width="22" height="22" aria-hidden="true" />
            <h3 id="pat-help-title" class="pat-modal__title">
              PAT 调用说明
            </h3>
          </div>
          <button type="button" class="pat-modal__close" aria-label="关闭" @click="showHelpModal = false">
            <Icon icon="tabler:x" width="18" height="18" aria-hidden="true" />
          </button>
        </header>

        <div class="pat-help">
          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              什么是 PAT
            </h4>
            <p class="pat-help__p">
              PAT（Personal Access Token）是你的个人访问令牌。Claude Code、Cursor、Claude Desktop、Cherry Studio 等支持 MCP 的客户端可凭借它调用软工集市论坛的搜贴、遍历帖子、读评论、发帖等能力，无需登录态。明文 token 仅在创建时显示一次，服务端只存 SHA-256 哈希。
            </p>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              MCP 接入地址
            </h4>
            <div class="pat-help__code-row">
              <code class="pat-help__code">POST https://ssemarket.cn/api/auth/mcp</code>
            </div>
            <p class="pat-help__p">
              请求头携带 <code class="pat-help__inline-code">Authorization: Bearer &lt;你的 PAT&gt;</code>，协议为 MCP 2025-06-18 Streamable HTTP 无状态 JSON 响应模式。PAT 需勾选 <code class="pat-help__inline-code">forum:read</code>（读取）和/或 <code class="pat-help__inline-code">forum:write</code>（写入）；只勾选 <code class="pat-help__inline-code">agent:chat</code> 时此入口没有论坛工具。
            </p>
            <p class="pat-help__p">
              旧版入口 <code class="pat-help__inline-code">https://ssemarket.cn/api/v1/agent/mcp</code> 仍提供小秋智能体对话（<code class="pat-help__inline-code">xiaoqiu_chat</code>），需要 <code class="pat-help__inline-code">agent:chat</code> scope。
            </p>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              AI 快速开始
            </h4>
            <p class="pat-help__p">
              复制页面上方的预设提示词发给 AI 客户端，它会自动帮你完成 MCP 配置并验证连通性；创建 token 成功后的弹窗里还可以一键复制已填入 token 的版本。配置好后可以直接这样对话：
            </p>
            <ul class="pat-help__ul">
              <li>"帮我搜一下论坛里关于高数的帖子"</li>
              <li>"遍历一下技术分享分区最近的帖子"</li>
              <li>"把帖子 123 的正文、评论和楼中楼读给我"</li>
              <li>"帮我发个帖子，标题是'xxx'，内容是'xxx'，分区是'二手交易'"</li>
            </ul>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              工具列表与参数
            </h4>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_search_posts</span>
                <span class="pat-help__scope">scope: forum:read</span>
              </div>
              <p class="pat-help__tool-desc">
                搜贴：按关键词搜索可见帖子（匹配标题 / 正文 / 标签），支持分区、标签、时间范围与排序，offset 翻页。返回摘要、作者、评论数/点赞数/浏览数。
              </p>
              <table class="pat-help__table">
                <thead>
                  <tr><th>参数</th><th>类型</th><th>必填</th><th>说明</th></tr>
                </thead>
                <tbody>
                  <tr><td>query</td><td>string</td><td>是</td><td>搜索关键词（1-100 字）</td></tr>
                  <tr><td>partition</td><td>string</td><td>否</td><td>分区名称，或虚拟分区「精华帖」；留空搜索全部</td></tr>
                  <tr><td>tag</td><td>string</td><td>否</td><td>标签精确过滤（最多 50 字）</td></tr>
                  <tr><td>order</td><td>string</td><td>否</td><td>latest（默认）/ hot / comments / views / oldest</td></tr>
                  <tr><td>time_from / time_to</td><td>string</td><td>否</td><td>发帖时间范围，YYYY-MM-DD 或 RFC3339</td></tr>
                  <tr><td>limit</td><td>integer</td><td>否</td><td>每页条数 1-30，默认 10</td></tr>
                  <tr><td>offset</td><td>integer</td><td>否</td><td>偏移量 0-10000，配合 next_offset 翻页</td></tr>
                </tbody>
              </table>
            </div>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_list_posts</span>
                <span class="pat-help__scope">scope: forum:read</span>
              </div>
              <p class="pat-help__tool-desc">
                遍历帖子：按 post_id 倒序、用 before_id 游标稳定遍历全站可见帖子，可过滤分区和标签。把返回的 next_before_id 作为下一次 before_id，直到 has_more=false。
              </p>
              <table class="pat-help__table">
                <thead>
                  <tr><th>参数</th><th>类型</th><th>必填</th><th>说明</th></tr>
                </thead>
                <tbody>
                  <tr><td>before_id</td><td>integer</td><td>否</td><td>游标：返回 post_id 小于它的帖子；0 表示从最新帖子开始</td></tr>
                  <tr><td>limit</td><td>integer</td><td>否</td><td>每页条数 1-50，默认 20</td></tr>
                  <tr><td>partition</td><td>string</td><td>否</td><td>分区名称，或「精华帖」</td></tr>
                  <tr><td>tag</td><td>string</td><td>否</td><td>标签精确过滤</td></tr>
                </tbody>
              </table>
            </div>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_get_thread</span>
                <span class="pat-help__scope">scope: forum:read</span>
              </div>
              <p class="pat-help__tool-desc">
                读取帖子串：一次返回完整正文、一级评论以及每条评论下的楼中楼回复；评论用 after_id 翻页，回复超出 reply_limit 时返回 has_more_replies。
              </p>
              <table class="pat-help__table">
                <thead>
                  <tr><th>参数</th><th>类型</th><th>必填</th><th>说明</th></tr>
                </thead>
                <tbody>
                  <tr><td>post_id</td><td>integer</td><td>是</td><td>帖子 ID</td></tr>
                  <tr><td>after_id</td><td>integer</td><td>否</td><td>返回 comment_id 大于该值的一级评论，默认 0</td></tr>
                  <tr><td>comment_limit</td><td>integer</td><td>否</td><td>一级评论条数 1-50，默认 20</td></tr>
                  <tr><td>reply_limit</td><td>integer</td><td>否</td><td>每条评论返回的楼中楼条数 1-20，默认 5</td></tr>
                </tbody>
              </table>
            </div>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_get_post / forum_comments_v2 / forum_replies_v2 / forum_notifications / forum_feed_v2 / forum_me</span>
                <span class="pat-help__scope">scope: forum:read</span>
              </div>
              <p class="pat-help__tool-desc">
                forum_get_post(post_id)：读取单帖完整正文与图片；forum_comments_v2(post_id, after_id, limit)：一级评论分页；forum_replies_v2(post_id, parent_comment_id, after_id, limit)：楼中楼分页；forum_notifications(before_id, limit, read)：本人通知；forum_feed_v2(limit, offset, query, partition)：旧版列表接口；forum_me()：查看当前账号与 scopes。
              </p>
            </div>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_publish_v2</span>
                <span class="pat-help__scope">scope: forum:write</span>
              </div>
              <p class="pat-help__tool-desc">
                以 PAT 账号发帖 / 评论 / 回复。调用前必须先生成并持久化 idempotency_key，结果不确定时不要换 key 重发。
              </p>
              <table class="pat-help__table">
                <thead>
                  <tr><th>参数</th><th>类型</th><th>必填</th><th>说明</th></tr>
                </thead>
                <tbody>
                  <tr><td>idempotency_key</td><td>string</td><td>是</td><td>16-64 位字母/数字/下划线/连字符，每个逻辑操作一个</td></tr>
                  <tr><td>action</td><td>string</td><td>是</td><td>post / comment / reply</td></tr>
                  <tr><td>content</td><td>string</td><td>是</td><td>正文；帖子最多 10000 字，评论/回复最多 1000 字</td></tr>
                  <tr><td>title / partition</td><td>string</td><td>发帖必填</td><td>标题最多 30 字；分区不能为「课程交流」</td></tr>
                  <tr><td>post_id</td><td>integer</td><td>评论/回复必填</td><td>目标帖子 ID</td></tr>
                  <tr><td>parent_comment_id</td><td>integer</td><td>回复必填</td><td>目标一级评论 ID；reply_comment_id 可选</td></tr>
                  <tr><td>media_refs</td><td>string[]</td><td>否</td><td>最多 4 个本账号上传的图片引用</td></tr>
                </tbody>
              </table>
            </div>

            <div class="pat-help__tool-block">
              <div class="pat-help__tool-header">
                <span class="pat-help__tool">forum_upload_image / forum_action_status</span>
                <span class="pat-help__scope">scope: forum:write</span>
              </div>
              <p class="pat-help__tool-desc">
                forum_upload_image：上传 PNG/JPEG（idempotency_key、mime、sha256、data_base64，最多 8 MiB）到图床；forum_action_status(idempotency_key)：查询本账号写操作回执。
              </p>
            </div>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              自然语言对话示例（MCP 客户端）
            </h4>
            <p class="pat-help__p">
              配置好客户端后，直接这样对话，LLM 会自动调用对应工具并填充参数：
            </p>
            <pre class="pat-help__pre">你：搜一下"高数"相关的帖子

AI：（自动调用 forum_search_posts, query="高数"）
→ 找到 3 条相关帖子：...

你：把技术分享分区的帖子都翻一遍，看看这周有什么

AI：（自动调用 forum_list_posts, partition="技术分享"，
    再用返回的 next_before_id 继续翻页）
→ 共遍历 N 条帖子：...

你：把帖子 123 的正文和评论读给我

AI：（自动调用 forum_get_thread, post_id=123）
→ 帖子正文 + 一级评论 + 楼中楼回复

你：帮我发个帖子到"二手交易"分区，标题"出一本高数"，
    内容"九成新，50 元出"

AI：（自动调用 forum_publish_v2, action="post"，带 idempotency_key）
→ 已为你发布帖子，链接：https://ssemarket.cn/new/postdetail/12345</pre>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              直接 API 调用示例（curl）
            </h4>
            <p class="pat-help__p">
              本入口为无状态 Streamable HTTP（JSON 响应），每一步都是独立的 POST。以搜贴为例：
            </p>
            <pre class="pat-help__pre">curl -X POST https://ssemarket.cn/api/auth/mcp \
  -H "Authorization: Bearer sk_xq_xxxxxxxx" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "MCP-Protocol-Version: 2025-06-18" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "forum_search_posts",
      "arguments": { "query": "高数", "limit": 10 }
    }
  }'</pre>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              客户端配置示例（Claude Desktop / Cursor 等）
            </h4>
            <pre class="pat-help__pre">{
  "mcpServers": {
    "ssemarket": {
      "url": "https://ssemarket.cn/api/auth/mcp",
      "headers": {
        "Authorization": "Bearer sk_xq_xxxxxxxx"
      }
    }
  }
}</pre>
          </section>

          <section class="pat-help__section">
            <h4 class="pat-help__h4">
              安全建议
            </h4>
            <ul class="pat-help__ul">
              <li>token 一旦创建无法再次查看明文，请立即复制保存到密码管理器。</li>
              <li>为不同应用创建独立 token，并只勾选所需最小 scope。</li>
              <li>token 泄露请立即吊销，重新创建。</li>
              <li>调用时会回写最近使用时间，便于审计。</li>
            </ul>
          </section>
        </div>

        <div class="pat-modal__footer">
          <button type="button" class="pat-btn pat-btn--primary" @click="showHelpModal = false">
            知道了
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.pat-panel {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: 20px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
  padding: 18px;
  margin-bottom: 12px;
}

.pat-panel__head {
  margin-bottom: 14px;
}

.pat-panel__title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.pat-panel__title-icon {
  color: var(--accent);
  flex-shrink: 0;
}

.pat-panel__title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 600;
  color: var(--color-text);
}

.pat-panel__subtitle {
  margin: 0.35rem 0 0;
  font-size: 0.825rem;
  color: var(--color-text-muted);
  line-height: 1.5;
}

.pat-quickstart {
  padding: 14px;
  background: var(--accent-soft);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  margin-bottom: 16px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }

  &__title-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__icon {
    color: var(--accent);
    flex-shrink: 0;
  }

  &__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text);
  }

  &__desc {
    margin: 0 0 10px;
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  &__prompt {
    margin: 0 0 8px;
    padding: 12px;
    max-height: 220px;
    overflow-y: auto;
    background: var(--color-card);
    border: 1px solid var(--color-border);
    border-radius: 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--color-text);
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__hint {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.5;
  }
}

.pat-create {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px;
  background: var(--color-bg);
  border: 1px dashed var(--color-border);
  border-radius: 14px;
  margin-bottom: 16px;
}

.pat-field {
  display: block;
}

.pat-field__label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-secondary);
}

.pat-input {
  width: 100%;
  box-sizing: border-box;
  padding: 11px 14px;
  font-size: 15px;
  font-family: inherit;
  color: var(--color-text);
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  outline: none;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
}

.pat-scope-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pat-scope-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 12px;
  border: 1px solid var(--color-border);
  background: var(--color-card);
  color: var(--color-text-secondary);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  transition:
    border-color 0.15s ease,
    background 0.15s ease,
    color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &__name {
    font-weight: 600;
    color: var(--color-text);
    flex-shrink: 0;
  }

  &__desc {
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1.4;
  }

  &--on {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }

  &--on .pat-scope-chip__name {
    color: var(--accent);
  }

  &:hover {
    border-color: var(--accent);
  }
}

.pat-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 11px 18px;
  border-radius: 14px;
  font-size: 15px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  border: 1px solid transparent;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    filter 0.15s ease,
    transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;

  &--primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;

    &:hover:not(:disabled) {
      filter: brightness(1.05);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  }

  &--secondary {
    background: var(--color-bg);
    border-color: var(--color-border-strong);
    color: var(--accent);

    &:hover {
      background: var(--accent-soft);
      border-color: var(--accent);
    }
  }

  &--danger {
    background: var(--color-card);
    border-color: rgba(239, 68, 68, 0.35);
    color: #ef4444;

    &:hover {
      background: rgba(239, 68, 68, 0.06);
      border-color: rgba(239, 68, 68, 0.55);
    }
  }

  &--small {
    padding: 7px 12px;
    font-size: 13px;
    border-radius: 10px;
  }
}

.pat-overline {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--color-text-muted);
}

.pat-empty-hint {
  margin: 8px 0;
  font-size: 13px;
  color: var(--color-text-muted);
}

.pat-item {
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-bg);
  margin-bottom: 10px;

  &--inactive {
    opacity: 0.6;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
    flex-wrap: wrap;
  }

  &__name-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text);
    word-break: break-word;
  }

  &__badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;

    &--ok {
      background: rgba(34, 197, 94, 0.12);
      color: #22c55e;
    }

    &--muted {
      background: var(--color-card);
      color: var(--color-text-muted);
      border: 1px solid var(--color-border);
    }
  }

  &__prefix {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: var(--color-text-muted);
    background: var(--color-card);
    padding: 3px 8px;
    border-radius: 8px;
    border: 1px solid var(--color-border);
  }

  &__scopes {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
  }

  &__scope {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    background: var(--accent-soft);
    color: var(--accent);
    border: 1px solid transparent;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 12px;
    color: var(--color-text-muted);
    margin-bottom: 10px;
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
}

.pat-modal {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
  box-sizing: border-box;

  &__box {
    background: var(--color-card);
    border-radius: 18px;
    box-shadow: 0 10px 40px rgba(15, 23, 42, 0.2);
    max-width: 560px;
    width: 100%;
    padding: 20px;
    box-sizing: border-box;

    &--wide {
      max-width: 640px;
      max-height: 88vh;
      overflow-y: auto;
    }
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  &__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #22c55e;
  }

  &__title {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: var(--color-text);
  }

  &__close {
    background: transparent;
    border: none;
    color: var(--color-text-muted);
    cursor: pointer;
    padding: 4px;
    border-radius: 8px;

    &:hover {
      background: var(--color-bg);
      color: var(--color-text);
    }
  }

  &__warn {
    margin: 0 0 12px;
    font-size: 13px;
    color: #f59e0b;
    line-height: 1.5;
  }

  &__token-box {
    display: flex;
    gap: 8px;
    align-items: stretch;
    margin-bottom: 14px;
  }

  &__token {
    flex: 1;
    min-width: 0;
    padding: 12px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    color: var(--color-text);
    word-break: break-all;
    overflow-x: auto;
  }

  &__footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;

    &--split {
      justify-content: space-between;
      align-items: center;
    }
  }
}

.pat-help-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.pat-help {
  &__section {
    margin-bottom: 16px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  &__h4 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text);
  }

  &__p {
    margin: 0;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  &__ul {
    margin: 0;
    padding-left: 18px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);

    li {
      margin-bottom: 8px;
    }
  }

  &__code-row {
    margin-bottom: 8px;
  }

  &__code {
    display: block;
    padding: 10px 12px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: var(--color-text);
    word-break: break-all;
  }

  &__inline-code {
    padding: 1px 6px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: var(--accent);
  }

  &__pre {
    margin: 0;
    padding: 12px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text);
    overflow-x: auto;
    white-space: pre;
  }

  &__tool {
    display: inline-block;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent);
  }

  &__scope {
    display: inline-block;
    margin-left: 8px;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    background: var(--accent-soft);
    color: var(--accent);
  }

  &__tool-desc {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-muted);
  }

  &__tool-block {
    margin-bottom: 14px;
    padding: 12px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 10px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  &__tool-header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 6px;
  }

  &__table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
    font-size: 12px;

    th,
    td {
      padding: 6px 8px;
      border: 1px solid var(--color-border);
      text-align: left;
      vertical-align: top;
    }

    th {
      background: var(--color-card);
      font-weight: 600;
      color: var(--color-text);
      white-space: nowrap;
    }

    td {
      color: var(--color-text-secondary);

      &:first-child {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: var(--accent);
        white-space: nowrap;
      }

      &:nth-child(2),
      &:nth-child(3) {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        white-space: nowrap;
      }
    }

    strong {
      color: var(--accent);
    }
  }
}
</style>
