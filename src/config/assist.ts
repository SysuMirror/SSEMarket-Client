/** 集市发帖 AI 应答接口地址。 */
export function assistBaseUrl(): string {
  return import.meta.env.VITE_ASSIST_BASE_URL || '/api/v1/assist'
}
