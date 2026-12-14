import { Icon } from '@iconify/vue'
import { computed, createApp, defineComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePreviewPanGesture } from '@/composables/usePreviewPanGesture'

interface ImageShowerProps {
  imgs: string[]
  index: number
  close: () => void
}

const ZOOM_MIN = 50
const ZOOM_MAX = 300
const ZOOM_STEP = 25

const ImageShower = defineComponent({
  props: {
    imgs: {
      type: Array as () => string[],
      required: true,
    },
    index: {
      type: Number,
      default: 0,
    },
    close: {
      type: Function,
      required: true,
    },
  },
  setup(props: ImageShowerProps) {
    const imageLoaded = ref(false)
    const imageError = ref(false)
    const currentIndex = ref(Math.max(0, Math.min(props.index, props.imgs.length - 1)))
    const zoomPercent = ref(100)
    const viewportRef = ref<HTMLElement | null>(null)
    const baseWidth = ref(0)
    const baseHeight = ref(0)
    const currentUrl = computed(() => props.imgs[currentIndex.value] || '')
    const hasMultiple = computed(() => props.imgs.length > 1)

    const {
      isDragging,
      panMode,
      panStyle,
      panX,
      panY,
      resetPan,
      clampPan,
      onPointerDown,
      onPointerMove,
      onPointerUp,
    } = usePreviewPanGesture({
      zoomPercent,
      viewportRef,
      getContentSize: () => ({
        width: baseWidth.value * (zoomPercent.value / 100),
        height: baseHeight.value * (zoomPercent.value / 100),
      }),
      enabled: computed(() => imageLoaded.value),
    })

    const imageStyle = computed(() => {
      const scale = zoomPercent.value / 100
      return {
        width: baseWidth.value ? `${baseWidth.value * scale}px` : 'auto',
        height: baseHeight.value ? `${baseHeight.value * scale}px` : 'auto',
        ...panStyle.value,
      }
    })

    const getScrollbarWidth = () => {
      const scrollDiv = document.createElement('div')
      scrollDiv.style.cssText = 'width: 100px; height: 100px; overflow: scroll; position: absolute; top: -9999px;'
      document.body.appendChild(scrollDiv)
      const scrollbarWidth = scrollDiv.offsetWidth - scrollDiv.clientWidth
      document.body.removeChild(scrollDiv)
      return scrollbarWidth
    }

    const disableScroll = () => {
      document.body.style.overflow = 'hidden'
      document.body.style.paddingRight = `${getScrollbarWidth()}px`
    }

    const enableScroll = () => {
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
    }

    function resetView() {
      zoomPercent.value = 100
      imageLoaded.value = false
      imageError.value = false
      baseWidth.value = 0
      baseHeight.value = 0
      resetPan()
    }

    function handleImageLoad(event: Event) {
      const image = event.target as HTMLImageElement
      const { naturalWidth, naturalHeight } = image
      const viewport = viewportRef.value
      if (!naturalWidth || !naturalHeight || !viewport)
        return

      const maxWidth = Math.max(160, viewport.clientWidth - 32)
      const maxHeight = Math.max(160, viewport.clientHeight - 32)
      const aspectRatio = naturalWidth / naturalHeight
      let displayWidth = naturalWidth
      let displayHeight = naturalHeight

      if (displayWidth > maxWidth) {
        displayWidth = maxWidth
        displayHeight = displayWidth / aspectRatio
      }
      if (displayHeight > maxHeight) {
        displayHeight = maxHeight
        displayWidth = displayHeight * aspectRatio
      }

      baseWidth.value = displayWidth
      baseHeight.value = displayHeight
      imageLoaded.value = true
      nextTick(clampPan)
    }

    function setZoom(next: number) {
      zoomPercent.value = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next))
      nextTick(() => {
        if (panMode.value)
          clampPan()
      })
    }

    function zoomIn() {
      setZoom(zoomPercent.value + ZOOM_STEP)
    }

    function zoomOut() {
      setZoom(zoomPercent.value - ZOOM_STEP)
    }

    function resetZoom() {
      setZoom(100)
    }

    function handleWheel(event: WheelEvent) {
      if (!imageLoaded.value)
        return
      event.preventDefault()
      setZoom(zoomPercent.value + (event.deltaY < 0 ? 12 : -12))
    }

    function handleDoubleClick() {
      setZoom(zoomPercent.value === 100 ? 200 : 100)
    }

    function go(delta: number) {
      if (!hasMultiple.value)
        return
      goTo((currentIndex.value + delta + props.imgs.length) % props.imgs.length)
    }

    function goTo(index: number) {
      if (index < 0 || index >= props.imgs.length || index === currentIndex.value)
        return
      currentIndex.value = index
      resetView()
    }

    function preloadNeighbors() {
      if (!hasMultiple.value)
        return
      for (const offset of [-1, 1]) {
        const url = props.imgs[(currentIndex.value + offset + props.imgs.length) % props.imgs.length]
        const image = new Image()
        image.src = url
      }
    }

    function retry() {
      resetView()
    }

    let swipeStart: { x: number, y: number, id: number } | null = null
    function onSwipeStart(event: PointerEvent) {
      if (event.pointerType !== 'touch' || !hasMultiple.value)
        return
      swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId }
    }
    function onSwipeEnd(event: PointerEvent) {
      if (!swipeStart || swipeStart.id !== event.pointerId)
        return
      const dx = event.clientX - swipeStart.x
      const dy = event.clientY - swipeStart.y
      swipeStart = null
      if (zoomPercent.value === 100 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4)
        go(dx < 0 ? 1 : -1)
    }

    const touchPointers = new Map<number, { x: number, y: number }>()
    let touchPanStart: { x: number, y: number, panX: number, panY: number } | null = null
    let pinchStart: { distance: number, zoom: number } | null = null
    let lastTap = { at: 0, x: 0, y: 0 }

    function touchDistance() {
      const points = [...touchPointers.values()]
      if (points.length < 2)
        return 0
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
    }

    function onTouchStart(event: PointerEvent) {
      touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      viewportRef.value?.setPointerCapture(event.pointerId)
      if (touchPointers.size === 1) {
        touchPanStart = { x: event.clientX, y: event.clientY, panX: panX.value, panY: panY.value }
        pinchStart = null
      }
      else if (touchPointers.size === 2) {
        pinchStart = { distance: touchDistance(), zoom: zoomPercent.value }
        touchPanStart = null
      }
    }

    function onTouchMove(event: PointerEvent) {
      if (!touchPointers.has(event.pointerId))
        return
      touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (touchPointers.size >= 2 && pinchStart) {
        const distance = touchDistance()
        if (pinchStart.distance > 0)
          setZoom(pinchStart.zoom * distance / pinchStart.distance)
        event.preventDefault()
        return
      }
      if (touchPointers.size === 1 && touchPanStart && zoomPercent.value > 100) {
        panX.value = touchPanStart.panX + event.clientX - touchPanStart.x
        panY.value = touchPanStart.panY + event.clientY - touchPanStart.y
        clampPan()
        event.preventDefault()
      }
    }

    function onTouchEnd(event: PointerEvent) {
      if (!touchPointers.has(event.pointerId))
        return
      touchPointers.delete(event.pointerId)
      if (viewportRef.value?.hasPointerCapture(event.pointerId))
        viewportRef.value.releasePointerCapture(event.pointerId)
      if (touchPointers.size < 2)
        pinchStart = null
      if (touchPointers.size === 1) {
        const point = [...touchPointers.values()][0]
        touchPanStart = { x: point.x, y: point.y, panX: panX.value, panY: panY.value }
        return
      }
      touchPanStart = null
      if (touchPointers.size === 0 && zoomPercent.value === 100) {
        const now = Date.now()
        if (now - lastTap.at < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30) {
          setZoom(200)
          lastTap.at = 0
        }
        else {
          lastTap = { at: now, x: event.clientX, y: event.clientY }
        }
      }
    }

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        props.close()
        return
      }
      if (event.key === 'ArrowLeft')
        go(-1)
      if (event.key === 'ArrowRight')
        go(1)
      if (event.key === '+' || event.key === '=')
        zoomIn()
      if (event.key === '-')
        zoomOut()
      if (event.key === '0')
        resetZoom()
    }

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target === event.currentTarget)
        props.close()
    }

    watch(currentUrl, () => {
      resetView()
      preloadNeighbors()
    })

    onMounted(() => {
      disableScroll()
      document.addEventListener('keydown', handleKeydown)
      preloadNeighbors()
    })

    onUnmounted(() => {
      enableScroll()
      document.removeEventListener('keydown', handleKeydown)
    })

    return () => (
      <div
        class="fixed inset-0 z-9999 flex flex-col bg-black/85"
        onClick={handleBackdropClick}
      >
        <div class="z-10000 flex items-center justify-between gap-3 px-4 py-3 text-white">
          <span class="min-w-80px text-sm tabular-nums op-80">
            {hasMultiple.value ? `${currentIndex.value + 1} / ${props.imgs.length}` : ''}
          </span>
          <div class="flex max-w-[calc(100vw-96px)] items-center gap-1 overflow-x-auto rounded-full bg-black/35 px-2 py-1 backdrop-blur">
            <button
              class="h-32px w-32px flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-white op-80 disabled:cursor-not-allowed hover:bg-white/15 disabled:op-30 hover:op-100"
              aria-label="缩小"
              disabled={zoomPercent.value <= ZOOM_MIN}
              onClick={() => zoomOut()}
            >
              <Icon icon="tabler:zoom-out" width="18" height="18" />
            </button>
            <button
              class="min-w-48px cursor-pointer border-none bg-transparent text-xs text-white tabular-nums op-80 hover:op-100"
              title="重置为 100%"
              onClick={() => resetZoom()}
            >
              {zoomPercent.value}
              %
            </button>
            <button
              class="h-32px w-32px flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-white op-80 disabled:cursor-not-allowed hover:bg-white/15 disabled:op-30 hover:op-100"
              aria-label="放大"
              disabled={zoomPercent.value >= ZOOM_MAX}
              onClick={() => zoomIn()}
            >
              <Icon icon="tabler:zoom-in" width="18" height="18" />
            </button>
            <button
              class="h-32px w-40px cursor-pointer border-none bg-transparent text-[11px] text-white op-80 hover:op-100"
              title="适应窗口"
              onClick={() => resetZoom()}
            >
              适应
            </button>
            <a
              class="hidden h-32px w-32px flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-white op-80 hover:bg-white/15 hover:op-100 sm:flex"
              href={currentUrl.value}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="打开原图"
              title="打开原图"
            >
              <Icon icon="tabler:external-link" width="17" height="17" />
            </a>
            <a
              class="hidden h-32px w-32px flex cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-white op-80 hover:bg-white/15 hover:op-100 sm:flex"
              href={currentUrl.value}
              download
              target="_blank"
              rel="noopener noreferrer"
              aria-label="下载原图"
              title="下载原图"
            >
              <Icon icon="tabler:download" width="17" height="17" />
            </a>
          </div>
        </div>

        <button
          type="button"
          class="absolute right-3 top-3 z-10001 flex h-40px w-40px cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-white op-80 hover:bg-white/15 hover:op-100"
          aria-label="关闭图片预览"
          onClick={(event) => {
            event.stopPropagation()
            props.close()
          }}
        >
          <Icon icon="tabler:x" width="22" height="22" />
        </button>

        <div
          ref={viewportRef}
          class={`relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden px-4 pb-4 ${
            panMode.value ? 'cursor-grab' : 'cursor-default'
          } ${isDragging.value ? 'cursor-grabbing' : ''}`}
          onWheel={handleWheel}
          onDblclick={handleDoubleClick}
          onPointerdown={(event) => {
            if (event.pointerType === 'touch') {
              onSwipeStart(event)
              onTouchStart(event)
            }
            else {
              onPointerDown(event)
            }
          }}
          onPointermove={(event) => {
            if (event.pointerType === 'touch')
              onTouchMove(event)
            else
              onPointerMove(event)
          }}
          onPointerup={(event) => {
            if (event.pointerType === 'touch') {
              onSwipeEnd(event)
              onTouchEnd(event)
            }
            else {
              onPointerUp(event)
            }
          }}
          onPointercancel={(event) => {
            if (event.pointerType === 'touch')
              onTouchEnd(event)
            else
              onPointerUp(event)
          }}
        >
          {hasMultiple.value && (
            <button
              class="absolute left-4 z-10 h-40px w-40px flex cursor-pointer items-center justify-center rounded-full border-none bg-black/35 text-white op-80 backdrop-blur hover:bg-black/50 hover:op-100"
              aria-label="上一张"
              onClick={(event) => {
                event.stopPropagation()
                go(-1)
              }}
            >
              <Icon icon="tabler:chevron-left" width="24" height="24" />
            </button>
          )}
          {hasMultiple.value && (
            <button
              class="absolute right-4 z-10 h-40px w-40px flex cursor-pointer items-center justify-center rounded-full border-none bg-black/35 text-white op-80 backdrop-blur hover:bg-black/50 hover:op-100"
              aria-label="下一张"
              onClick={(event) => {
                event.stopPropagation()
                go(1)
              }}
            >
              <Icon icon="tabler:chevron-right" width="24" height="24" />
            </button>
          )}

          {!imageLoaded.value && !imageError.value && (
            <div class="absolute h-40px w-40px animate-spin border-3 border-white/30 border-t-white rounded-full" />
          )}

          {imageError.value
            ? (
                <div class="flex max-w-sm flex-col items-center gap-3 px-6 text-center text-white/80">
                  <Icon icon="tabler:photo-off" width="36" height="36" />
                  <p class="text-sm">图片加载失败，可能是链接已失效。</p>
                  <div class="flex gap-2">
                    <button
                      type="button"
                      class="rounded-full bg-white/15 px-4 py-2 text-xs text-white hover:bg-white/25"
                      onClick={(event) => {
                        event.stopPropagation()
                        retry()
                      }}
                    >
                      重试
                    </button>
                    <a
                      class="rounded-full bg-white/15 px-4 py-2 text-xs text-white hover:bg-white/25"
                      href={currentUrl.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={event => event.stopPropagation()}
                    >
                      打开原图
                    </a>
                  </div>
                </div>
              )
            : (
                <img
                  key={currentUrl.value}
                  src={currentUrl.value}
                  alt="preview"
                  draggable={false}
                  decoding="async"
                  class={`max-h-full max-w-full select-none object-contain rounded-lg shadow-2xl transition-opacity duration-200 ${
                    imageLoaded.value ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={imageStyle.value}
                  onLoad={handleImageLoad}
                  onError={() => {
                    imageError.value = true
                    imageLoaded.value = true
                  }}
                />
              )}
        </div>

        {hasMultiple.value && (
          <div class="z-10000 flex max-w-full gap-2 overflow-x-auto px-4 pb-4 pt-1">
            {props.imgs.map((url, index) => (
              <button
                key={`${url}-${index}`}
                type="button"
                class={`h-56px w-56px flex-none overflow-hidden rounded-lg border-2 bg-black/30 p-0 transition-all ${
                  index === currentIndex.value ? 'border-white opacity-100' : 'border-transparent opacity-55 hover:opacity-90'
                }`}
                aria-label={`查看第 ${index + 1} 张图片`}
                aria-current={index === currentIndex.value ? 'true' : undefined}
                onClick={(event) => {
                  event.stopPropagation()
                  goTo(index)
                }}
              >
                <img src={url} alt="" class="h-full w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>
    )
  },
})

/**
 * 灯箱主动关闭（X/ESC/背景点击）标记：关闭走 history.back()，popstate 异步落地，
 * 落地前 history.state 仍是灯箱 pushState(null) 的那条记录——详情页返回兜底
 * 此刻同步读 state 会误判「无上级」，凭此标记延迟重读；200ms 自清兜底
 */
let lightboxClosing = false
let lightboxClosingTimer: ReturnType<typeof setTimeout> | undefined

function markLightboxClosing() {
  lightboxClosing = true
  if (lightboxClosingTimer)
    clearTimeout(lightboxClosingTimer)
  lightboxClosingTimer = setTimeout(() => {
    lightboxClosing = false
    lightboxClosingTimer = undefined
  }, 200)
}

function isLightboxClosing() {
  return lightboxClosing
}

/** showImg 兼容旧调用：单图 / 多图 + 初始下标。 */
function showImg(input: string | string[], index = 0) {
  const imgs = (Array.isArray(input) ? input : [input]).map(url => url.trim()).filter(Boolean)
  if (!imgs.length)
    return

  const div = document.createElement('div')
  document.body.appendChild(div)

  const app = createApp(ImageShower, {
    imgs,
    index: Math.max(0, Math.min(index, imgs.length - 1)),
    close: () => {
      app.unmount()
      document.body.removeChild(div)
      window.removeEventListener('popstate', handlePopState)
      if (window.history.length > 1) {
        markLightboxClosing()
        history.back()
      }
    },
  })

  app.mount(div)

  function handlePopState() {
    app.unmount()
    document.body.removeChild(div)
    window.removeEventListener('popstate', handlePopState)
  }

  window.addEventListener('popstate', handlePopState)
  history.pushState(null, '', window.location.href)
}

export { isLightboxClosing, showImg }
