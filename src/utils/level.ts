/**
 * @description 等级
 * @param {number} userScore
 */
function levelNameHandler(userScore: number): string {
  if (!userScore && userScore !== 0) {
    return 'lV? undefined'
  }
  if (userScore < 100) {
    return 'Lv0 菜鸟'
  }
  if (userScore >= 100 && userScore < 300) {
    return 'Lv1 大虾'
  }
  if (userScore >= 300 && userScore < 600) {
    return 'Lv2 码农'
  }
  if (userScore >= 600 && userScore < 1000) {
    return 'Lv3 程序猿'
  }
  if (userScore >= 1000 && userScore < 2000) {
    return 'Lv4 工程师'
  }
  if (userScore >= 2000 && userScore < 3000) {
    return 'Lv5 大牛'
  }
  if (userScore >= 3000 && userScore < 4000) {
    return 'Lv6 专家'
  }
  if (userScore >= 4000 && userScore < 5000) {
    return 'Lv7 大神'
  }
  if (userScore >= 5000) {
    return '祖师爷'
  }
  return 'lV? undefined'
}

function levelClassHandler(userScore: number) {
  if (!userScore && userScore !== 0) {
    return 'level-undefined'
  }
  if (userScore < 100) {
    return 'level-0'
  }
  if (userScore >= 100 && userScore < 300) {
    return 'level-1'
  }
  if (userScore >= 300 && userScore < 600) {
    return 'level-2'
  }
  if (userScore >= 600 && userScore < 1000) {
    return 'level-3'
  }
  if (userScore >= 1000 && userScore < 2000) {
    return 'level-4'
  }
  if (userScore >= 2000 && userScore < 3000) {
    return 'level-5'
  }
  if (userScore >= 3000 && userScore < 4000) {
    return 'level-6'
  }
  if (userScore >= 4000 && userScore < 5000) {
    return 'level-7'
  }
  if (userScore >= 5000) {
    return 'level-8'
  }
  return 'lV-undefined'
}

// 经验
function levelExpHandler(userScore: number) {
  if (!userScore && userScore !== 0) {
    return '0'
  }
  if (userScore < 100) {
    return '100'
  }
  if (userScore >= 100 && userScore < 300) {
    return '300'
  }
  if (userScore >= 300 && userScore < 600) {
    return '600'
  }
  if (userScore >= 600 && userScore < 1000) {
    return '1000'
  }
  if (userScore >= 1000 && userScore < 2000) {
    return '2000'
  }
  if (userScore >= 2000 && userScore < 3000) {
    return '3000'
  }
  if (userScore >= 3000 && userScore < 4000) {
    return '4000'
  }
  if (userScore >= 4000) {
    return '5000' // 满级就是5000
  }
  return '0' // 默认返回0
}

/** 等级短标签（Lv 数字形式，用于信息流小徽章；祖师爷特殊） */
function levelShortHandler(userScore: number): string {
  if (userScore >= 5000)
    return '祖师'
  const thresholds = [100, 300, 600, 1000, 2000, 3000, 4000]
  for (let i = 0; i < thresholds.length; i++) {
    if (userScore < thresholds[i])
      return `Lv${i}`
  }
  return 'Lv7'
}

/** 等级色调（信息流小徽章着色）：低灰 / 中蓝 / 高橙 / 顶级红，取值走语义 token */
function levelToneHandler(userScore: number): 'low' | 'mid' | 'high' | 'top' {
  if (userScore >= 4000)
    return 'top'
  if (userScore >= 1000)
    return 'high'
  if (userScore >= 300)
    return 'mid'
  return 'low'
}

/** 满级(Lv8)称号：优先自定义称号，未自定义时显示用户名。 */
function titleNameHandler(userScore: number, customTitle: string | undefined, userName: string | undefined): string {
  if (userScore < 5000)
    return levelNameHandler(userScore)
  const title = (customTitle ?? '').trim()
  if (title)
    return title
  return (userName ?? '').trim() || 'Lv8'
}

export { levelClassHandler, levelExpHandler, levelNameHandler, levelShortHandler, levelToneHandler, titleNameHandler }
