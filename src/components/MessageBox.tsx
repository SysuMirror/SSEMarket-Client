/**
 * 全站统一提示入口（兼容层）。
 * 旧实现（#msgbox-root 灰色大块）已移除，showMsg 现转调 utils/snackbar 的统一 toast：
 * 默认 PC 顶部居中 / 移动端底部居中，3s 自动消失，无按钮。
 * 保留原模块路径与 showMsg 具名导出，全站 54 处调用方无需改动。
 */
import { showSnackbar } from '@/utils/snackbar'

/** 提示类型，缺省为 info */
type MsgType = 'success' | 'error' | 'info' | 'warning'

function showMsg(msg: string, type: MsgType = 'info') {
  showSnackbar({ message: msg, type })
}

export { showMsg }
