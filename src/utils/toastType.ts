/**
 * 提示语义类型与中文关键词推断（纯函数模块，无任何副作用）。
 * 独立成模块的原因：utils/snackbar 顶层引入样式且操作 DOM，Node 测试环境无法直接加载；
 * 推断逻辑保持零依赖，供 snackbar 与 MessageBox 兼容层复用。
 */

/** 提示语义类型：info=中性蓝 / success=成功绿 / error=错误红 / warning=警示黄 */
export type ToastType = 'success' | 'error' | 'info' | 'warning'

/** 错误类关键词：优先级最高，命中即判 error（“请先登录”属于登录前置失败，归 error 而非 warning） */
const ERROR_KEYWORDS: readonly string[] = [
  '失败',
  '错误',
  '无法',
  '不支持',
  '超时',
  '无效',
  '不存在',
  '请先登录',
  '禁止',
]

/** 警示类关键词：表单校验、输入提醒类文案，命中判 warning */
const WARNING_KEYWORDS: readonly string[] = [
  '请输入',
  '请填写',
  '请选择',
  '请上传',
  '不能为空',
  '不能超过',
  '至少',
  '最多',
]

/** 成功类关键词：操作完成、状态变更类文案，命中判 success */
const SUCCESS_KEYWORDS: readonly string[] = [
  '已置顶',
  '已取消置顶',
  '已保存',
  '已收藏',
  '已删除',
  '已公开',
  '已设为',
  '已退出',
  '已复制',
  '成功',
  '已切换',
  '已禁用',
  '已启用',
  '欢迎',
]

function containsAny(text: string, keywords: readonly string[]): boolean {
  return keywords.some(keyword => text.includes(keyword))
}

/**
 * @description 按中文关键词推断提示语义类型；规则按 error > warning > success 顺序匹配。
 * 推断策略保守：任何规则都未命中（含空串、纯英文、服务端透传文案）时一律返回 info，
 * 避免把中性信息误染成成功或失败；调用方在语义明确时应显式传入 type 覆盖推断结果。
 * @param {string} message 提示文案
 * @return {ToastType} 推断出的语义类型
 */
export function inferMsgType(message: string): ToastType {
  const text = typeof message === 'string' ? message : ''
  if (containsAny(text, ERROR_KEYWORDS))
    return 'error'
  if (containsAny(text, WARNING_KEYWORDS))
    return 'warning'
  if (containsAny(text, SUCCESS_KEYWORDS))
    return 'success'
  return 'info'
}
