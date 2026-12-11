export function xiaoqiuPageURL(): string {
  return `${import.meta.env.BASE_URL}smart-xiaoqiu`
}

export function openXiaoqiuNewTab() {
  window.open(xiaoqiuPageURL(), '_blank', 'noopener,noreferrer')
}
