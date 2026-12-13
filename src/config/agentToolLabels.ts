/**
 * 小秋 agent 中间步骤的中文适配层：
 * 服务端步骤帧形如「sql_post_search中间步骤keyword=长跑月, limit=10」，
 * 这里把英文工具名与原始参数串翻译为面向用户的中文动作描述。
 */

/** 工具名 → 中文动作（未收录的工具回落为「调用 工具名」） */
const TOOL_LABELS: Record<string, string> = {
  sql_post_search: '检索帖子',
  sql_latest_posts: '获取最新帖子',
  sql_board_stats: '查看版块统计',
  sql_hot_posts: '获取热门帖子',
  sql_read: '阅读帖子',
  sql_read_post: '阅读帖子',
  search_posts: '检索帖子',
  browse_posts: '浏览帖子列表',
  read_post: '阅读帖子详情',
  get_post: '查看帖子',
  sql_user_search: '查找用户',
  search_users: '查找用户',
  sql_comment_search: '查找评论',
  web_search: '联网检索',
  knowledge_search: '查阅知识库',
  get_time: '查询当前时间',
}

/** 参数名 → 中文（未收录的参数保留原键名） */
const PARAM_LABELS: Record<string, string> = {
  keyword: '关键词',
  query: '查询',
  limit: '条数',
  top_k: '条数',
  offset: '偏移',
  user_id: '用户 ID',
  post_id: '帖子 ID',
  date_from: '起始',
  date_to: '截止',
  start_time: '起始',
  end_time: '截止',
  content: '内容',
}

/** 工具名 → 中文动作（未知工具回落原名） */
export function toolLabelOf(tool: string): string {
  return TOOL_LABELS[tool] ?? tool
}

/** 参数串「k=v, k=v」→ 中文键值描述（原样不含 = 时原样返回） */
export function beautifyParams(raw: string): string {
  return raw
    .split(/[,，]/)
    .map(part => part.trim())
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf('=')
      if (eq === -1)
        return pair
      const key = pair.slice(0, eq).trim()
      const value = pair.slice(eq + 1).trim()
      return `${PARAM_LABELS[key] ?? key}：${value}`
    })
    .join('、')
}

export interface AgentStepView {
  /** 步骤标签（含【】包裹，与既有步骤卡样式一致） */
  label: string
  /** 面向用户的参数描述 */
  text: string
  /** 是否成功识别为已知工具（未知工具时调用方应保留原文以便排查） */
  known: boolean
}

/** 把工具调用步骤的原始文本翻译为中文展示 */
export function beautifyAgentStep(raw: string): AgentStepView {
  const m = raw.match(/^([A-Za-z][\w-]*)(?:中间步骤)?\s*([\s\S]*)$/)
  if (!m)
    return { label: '【专家进展】', text: raw, known: false }

  const tool = m[1]
  const rest = m[2].trim()
  const toolLabel = TOOL_LABELS[tool]

  if (!toolLabel)
    return { label: '【专家进展】', text: raw, known: false }

  const params = rest
    .split(/[,，]/)
    .map(part => part.trim())
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf('=')
      if (eq === -1)
        return pair
      const key = pair.slice(0, eq).trim()
      const value = pair.slice(eq + 1).trim()
      const zh = PARAM_LABELS[key] ?? key
      return `${zh}：${value}`
    })

  return {
    label: `【${toolLabel}】`,
    text: params.length ? params.join('、') : '正在执行…',
    known: true,
  }
}
