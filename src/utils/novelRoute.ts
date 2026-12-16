/** 小说专区路由：集中生成路径，避免各处硬编码字符串。 */

export function novelBookPath(novelID: number) {
  return { path: `/novel/book/${novelID}` }
}

export function novelReadPath(chapterID: number) {
  return { path: `/novel/read/${chapterID}` }
}

export function novelWritePath(novelID?: number) {
  if (novelID && novelID > 0)
    return { path: '/novel/write', query: { novel: String(novelID) } }
  return { path: '/novel/write' }
}
