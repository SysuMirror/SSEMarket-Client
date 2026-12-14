import { addCollection } from '@iconify/vue'
import tablerSubset from '@/assets/icons/tabler-subset.json'

/**
 * 站内用到的 tabler 图标本地注册（只含 src 里实际引用的图标，数据取自 Iconify 的 tabler 集）。
 *
 * 根因：`@iconify/vue` 默认在运行时向 api.unisvg.com（及备用源）拉取图标数据，
 * 目标网络下该域名可能被拦截或长时间超时，图标位会空白或很晚才出现。
 * 本地注册后零网络依赖、首帧即可渲染；未收录的图标（接口下发的未知图标名）仍走运行时加载。
 *
 * 新增图标后重新生成：python3 scripts/fetch-tabler-icons.py . src/assets/icons/tabler-subset.json
 */
addCollection(tablerSubset as Parameters<typeof addCollection>[0])

export {}
