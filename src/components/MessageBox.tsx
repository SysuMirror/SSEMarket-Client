/**
 * 全站统一提示入口（兼容层）。
 * 旧实现（#msgbox-root 灰色大块）已移除，showMsg 现转调 utils/snackbar 的统一 toast：
 * 默认 PC 顶部居中 / 移动端底部居中，3s 自动消失，无按钮。
 * 保留原模块路径与 showMsg 具名导出，全站调用方无需改动。
 */
import { inferMsgType, showSnackbar } from '@/utils/snackbar'
import type { ToastType } from '@/utils/snackbar'

/**
 * @description 显示提示；未显式传 type 时按文案关键词推断语义
 * （错误红/警示黄/成功绿/中性蓝），推断保守，未命中规则保持 info。
 * @param {string} msg 提示文案
 * @param {ToastType} [type] 语义类型，缺省自动推断
 */
function showMsg(msg: string, type?: ToastType) {
  showSnackbar({ message: msg, type: type ?? inferMsgType(msg) })
}

export { showMsg }
