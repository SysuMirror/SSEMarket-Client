import { ref } from 'vue'

const DESKTOP_KEY = 'xq_launcher_desktop'
const MOBILE_KEY = 'xq_launcher_mobile'

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) !== '0'
  }
  catch {
    return true
  }
}

function write(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? '1' : '0')
  }
  catch {
    // ignore storage failures
  }
}

const desktopEnabled = ref(read(DESKTOP_KEY))
const mobileEnabled = ref(read(MOBILE_KEY))

function setDesktopEnabled(value: boolean) {
  desktopEnabled.value = value
  write(DESKTOP_KEY, value)
}

function setMobileEnabled(value: boolean) {
  mobileEnabled.value = value
  write(MOBILE_KEY, value)
}

export function useXiaoqiuLauncherStore() {
  return { desktopEnabled, mobileEnabled, setDesktopEnabled, setMobileEnabled }
}
