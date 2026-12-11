import { getOpsAgentBaseURL } from '@/utils/apiBase'

/** OpsAgent 对外根路径（与主站同域反代或独立子域由环境变量决定）。 */
export function opsagentBaseURL(): string {
  return getOpsAgentBaseURL()
}
