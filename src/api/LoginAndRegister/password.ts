export const PASSWORD_ENCODING_PREFIX = 'v2:'

/** 密码字段的传输编码：显式版本标记 + 明文，仅经 HTTPS 传输。 */
export function encodePassword(password: string): string {
  return `${PASSWORD_ENCODING_PREFIX}${password}`
}
