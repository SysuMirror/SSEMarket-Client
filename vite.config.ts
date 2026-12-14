import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import vueJsxPlugin from '@vitejs/plugin-vue-jsx'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import dnsPrefetchPlugin from './plugins/vite-plugin-dns-prefetch'
// https://vitejs.dev/config/
// 路由地址固定 /new/，静态资源按 package/release 隔离，避免灰度切换时混包。
const routerBase = process.env.VITE_ROUTER_BASE || (process.env.CF_PAGES ? '/' : '/new/')
const base = process.env.VITE_BASE || routerBase
const releaseOutDir = process.env.VITE_RELEASE_OUT_DIR

if (process.env.NODE_ENV === 'production' && !releaseOutDir) {
  throw new Error('Refusing to build into the default dist directory. Use pnpm build:release <package> <release> [out-dir].')
}

export default defineConfig({
  base,
  // dev-only：本地开发经代理直连生产后端（构建产物不受影响）。
  // agent=宿主网络 8100 稳定；Go 的 docker-proxy 回环发布已废（000），
  // 必须打桥接 IP，启动时以 VITE_GO_API_TARGET 注入（容器重建后 IP 会变，需重解析）
  server: {
    // 允许通过 whistle 等代理以 ssemarket.cn 域名访问本地 dev（域名转发场景）
    allowedHosts: ['ssemarket.cn'],
    proxy: {
      '/api/v1/agent': {
        target: 'http://127.0.0.1:8100',
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_GO_API_TARGET || 'http://172.18.0.7:8080',
        changeOrigin: true,
      },
    },
  },
  plugins: [
    vue(),
    vueJsxPlugin(),
    UnoCSS(),
    // analyzer({
    //   analyzerMode: 'server', // 默认值，启动本地服务器
    //   openAnalyzer: true, // 自动打开浏览器
    //   analyzerPort: 8888, // 分析服务器端口
    // }),
    dnsPrefetchPlugin({
      maxLinks: 5,
      // 只预解析首屏真正会连的第三方图床；不传 include 时插件不输出任何标签
      // （产物里扫到的 URL 大多是 SVG 命名空间、注释之类的噪声）。
      include: ['image.ssemarket.cn'],
    }),
  ],
  build: {
    outDir: releaseOutDir || 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return
          }
          // pnpm 路径形如 .pnpm/<包>@<版本>/node_modules/<包>/...，取最后一段 node_modules 之后的包路径
          id = id.slice(id.lastIndexOf('node_modules/') + 'node_modules/'.length)

          // 只在动态 import() 里用到的库必须返回 undefined，让 rollup 按 import() 自动分包。
          // 一旦并进入口静态引用的 chunk（vendor / vue / markdown），它就会被 modulepreload 拖进首屏：
          // 视频（artplayer + hls.js）、音乐（howler）、日期选择器（@vuepic/vue-datepicker 及其
          // @vueuse / @floating-ui 依赖）、表情面板（emoji-mart ≈ 500KB）、上传（tus-js-client）、
          // date-fns、github-markdown-css、pdfjs 的垫片都是这一类。
          if (id.includes('artplayer') || id.includes('hls.js') || id.includes('howler')
            || id.includes('@vuepic') || id.includes('@vueuse') || id.includes('@floating-ui') || id.includes('vue-demi')
            || id.includes('emoji-mart') || id.includes('@emoji-mart/data')
            || id.includes('date-fns') || id.includes('tus-js-client')
            || id.includes('github-markdown-css') || id.includes('dommatrix') || id.includes('web-streams-polyfill')) {
            return
          }

          if (/^(?:vue|vue-router|@vue\/[^/]+|@iconify\/vue)\//.test(id)) {
            return 'vue'
          }

          // markdown-it 及其依赖（linkify-it / mdurl / uc.micro / entities / punycode / url-parse …），
          // 与 katex、dompurify 一起组成正文渲染 chunk，只在渲染 Markdown 的页面加载
          if (id.includes('markdown-it') || id.includes('dompurify') || id.includes('katex') || id.includes('@vscode/markdown-it-katex')
            || /^(?:linkify-it|mdurl|uc\.micro|entities|punycode\.js|url-parse|querystringify|requires-port|js-base64)\//.test(id)) {
            return 'markdown'
          }

          // 不知道以后会不会换高亮包, 单独提出来吧
          if (id.includes('prismjs')) {
            return 'prismjs'
          }

          if (id.includes('crypto-js')) {
            return 'cryptoJs'
          }

          if (id.includes('pdfjs-dist')) {
            return 'pdfjs'
          }

          return 'vendor'
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
