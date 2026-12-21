export const XIAOXI_LETTER_PATH = '/xiaoxi-letter'

// 顶部搜索框 / 搜索页命中这些关键词时，直接展示或跳转到「小汐有话说 · 2027 新年信箱」活动页。
// 关键字由产品侧自行设计：活动名、信箱、导员/苏院/信使等常见叫法都能命中。
const KEYWORDS = [
  '小汐有话说',
  '新年信箱',
  '2027新年信箱',
  '2027信箱',
  '小汐信箱',
  '小汐信使',
  '写给导员',
  '给导员写信',
  '写给苏院',
  '信箱墙',
  '信件墙',
  '新年信',
  '小汐的信',
]

const EXACT_KEYWORDS = ['小汐', '信箱']

function normalize(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s·・:：,，。.!！?？\-_/\\]/g, '')
}

export function isXiaoxiLetterKeyword(raw: string): boolean {
  const value = normalize(raw || '')
  if (!value)
    return false
  if (EXACT_KEYWORDS.some(k => value === normalize(k)))
    return true
  return KEYWORDS.some(k => value === normalize(k) || value.includes(normalize(k)))
}
