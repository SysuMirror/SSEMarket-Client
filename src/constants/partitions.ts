export interface PartitionItem {
  name: string
  icon: string
  key: string
  description: string
  sticker?: string
}

/** 内容分区：图标用于导航，sticker 作为低透明度背景贴图，避免空卡片。 */
export const CONTENT_PARTITIONS: PartitionItem[] = [
  { name: '学习交流', icon: 'tabler:school', key: 'study', description: '知识碰撞，学术思辨。', sticker: '/partitions/study.jpg' },
  { name: '生活日常', icon: 'tabler:coffee', key: 'daily-life', description: '言短情长，抒发心声。', sticker: '/partitions/daily-life.png' },
  { name: '社团活动', icon: 'tabler:users', key: 'club', description: '社团联谊，活动共享。', sticker: '/partitions/club.jpg' },
  { name: '实习就业', icon: 'tabler:briefcase', key: 'internship', description: '梦想职路，共创未来。', sticker: '/partitions/internship.jpg' },
  { name: '期末资料', icon: 'tabler:file-text', key: 'materials', description: '资料共享，备考互助。', sticker: '/partitions/materials.jpg' },
  { name: '宿舍生活', icon: 'tabler:home', key: 'dormitory', description: '同窗共处，生活点滴。', sticker: '/partitions/dormitory.jpg' },
  { name: '技术分享', icon: 'tabler:code', key: 'tech', description: '代码实践，技术交流。', sticker: '/partitions/tech.jpg' },
  { name: '课程专区', icon: 'tabler:book', key: 'course', description: '课程内容，分享交流。', sticker: '/partitions/course.jpg' },
  { name: '组团捞人', icon: 'tabler:user-plus', key: 'team-up', description: '组队拼人，结伴同行。', sticker: '/partitions/team-up.jpg' },
  { name: '其他', icon: 'tabler:dots', key: 'misc', description: '畅所欲言，创意无限。', sticker: '/partitions/misc.jpg' },
]

/** 发帖可选分区（含主页） */
export const POST_PARTITION_OPTIONS = ['主页', ...CONTENT_PARTITIONS.map(p => p.name)] as const
