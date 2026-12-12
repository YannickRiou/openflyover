import { useEffect, useRef } from 'react'
import { deviceBudget } from '../core/deviceBudget'
import { useBatchStore } from '../export/batch'
import { isExportBusy, useExportStore } from '../export/store'
import { useMusicPreview } from '../film/audio'
import { getMediaBitmaps, mediaToLoad } from '../film/media'
import type { FilmMedia } from '../film/model'
import { clipRateAt, updateMedia, updateText } from '../film/timeline'
import { getPreviewVideos } from '../film/video'
import { useRegionStore } from '../osm/region'
import { getSettingsHistory } from '../project/history'
import { editFilm } from '../scene/usePacing'
import { useForestStore, useGlacierStore, useLandmarkStore, useWaterStore } from '../osm/store'
import { useFilmClock } from '../scene/usePacing'
import { useAppStore } from '../state/store'
import { useWeatherStore } from '../weather/store'
import { createCardImages, createLogos, loadOverlayFonts } from './assets'
import { overlayFilmFrameAt } from './data'
import { boxAt, offsetFor } from './dragPlacement'
import { drawOverlay, overlayTime, type DrawnWidget, type FrostRect } from './draw'
import { createOverlayFilmCache, overlayExtras, photoAssets } from './exportOverlay'
import { EDGE_MARGIN, SAFE_MARGIN } from './settings'

/**
 * Preview of the film overlay: a 2D canvas stacked over the 3D view, redrawn by `drawOverlay` on the next animation
 * frame after any change of what it reads (store subscriptions, no React render per frame). Video clips are video
 * elements playing along during the playback, seeked to the film time when scrubbing (none during an export, which
 * decodes its own frames). Rendered while there is a track.
 * Hidden during an export or a batch (the preview shows its frames: a frozen overlay beside a moving view is
 * confusing, and the export composes its own overlay), drawn again once it ends.
 * While the film is paused, a photo card or a text of the timeline can be dragged with the mouse: it then sits at a free position.
 */
export function OverlayCanvas() {
  // the full credits close every film: there is always something to draw
  const enabled = useAppStore((s) => s.tracks.length > 0)
  return enabled ? <OverlayPreview /> : null
}

/** An export or a batch is running (the same notion as the shell's `exporting`, App.tsx). */
const exporting = () => isExportBusy(useExportStore.getState().phase) || useBatchStore.getState().phase === 'running'

/** Photos decoded this long before they appear (seconds of film time). */
const PHOTO_AHEAD_S = 2

function OverlayPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  /** one element per glass panel, under the canvas: the page blurs the 3D view behind it (`backdrop-filter`), as an export blurs its frame */
  const frostRef = useRef<HTMLDivElement>(null)
  const clock = useFilmClock()
  const clockRef = useRef(clock)
  const scheduleRef = useRef<() => void>(() => {})
  useEffect(() => {
    clockRef.current = clock
    scheduleRef.current()
  }, [clock])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let raf = 0
    let disposed = false
    let fontsReady = false
    const film = createOverlayFilmCache()
    const logos = createLogos(() => schedule())
    const bitmaps = getMediaBitmaps()
    const videos = getPreviewVideos()
    const cardImage = createCardImages(() => schedule())

    const frosted: FrostRect[] = []
    /** boxes of the last frame drawn: what the pointer can pick up */
    let boxes: DrawnWidget[] = []
    /** The blurred elements follow the panels of the frame just drawn (none: all removed). */
    const syncFrost = (scale: number) => {
      const host = frostRef.current
      if (!host) return
      while (host.childElementCount > frosted.length) host.lastElementChild?.remove()
      frosted.forEach((r, i) => {
        const el = (host.children[i] as HTMLElement | undefined) ?? host.appendChild(document.createElement('div'))
        const blur = `blur(${r.blur / 2 / scale}px)`
        Object.assign(el.style, { position: 'absolute', left: `${r.x / scale}px`, top: `${r.y / scale}px`, width: `${r.width / scale}px`, height: `${r.height / scale}px`, borderRadius: `${r.radius / scale}px`, opacity: String(r.opacity), backdropFilter: blur, webkitBackdropFilter: blur })
      })
      frosted.length = 0
    }
    const draw = () => {
      raf = 0
      boxes = []
      const { tracks, playback, settings } = useAppStore.getState()
      const overlay = settings.overlay
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      // the 3D view's ratio at most: an iPhone's 3 would make 4× the pixels of its 3D view (1.5 while moving)
      const dpr = Math.min(window.devicePixelRatio || 1, deviceBudget().maxPixelRatio)
      const pixelW = Math.max(1, Math.round(width * dpr))
      const pixelH = Math.max(1, Math.round(height * dpr))
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW
        canvas.height = pixelH
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      // first frame only once the fonts are there: no flash of fallback faces
      const data = tracks.length > 0 ? film() : null
      if (!fontsReady || !data || width === 0 || height === 0) return syncFrost(1)

      const frame = overlayFilmFrameAt(data, playback.progress)
      logos.sync(overlay.logos.map((logo) => logo.image))
      ctx.setTransform(pixelW / width, 0, 0, pixelH / height, 0, 0)
      const time = overlayTime(clockRef.current, playback.progress, playback.timeS)
      // decode the photos coming up before they fade in
      for (const id of mediaToLoad(settings.film.media, time.timeS, PHOTO_AHEAD_S)) bitmaps.get(id)
      const sound = { ...playback, muted: useMusicPreview.getState().muted }
      const video = (item: FilmMedia, clipS: number) => videos.frame(item, clipS, sound, clipRateAt(item, data.whole.path, clockRef.current, time.timeS))
      boxes = drawOverlay(ctx, frame, overlay, { width, height }, { logos: logos.logos(), ...photoAssets(), video, cardImage }, { ...overlayExtras(time, playback.progress), frost: (rect) => frosted.push(rect) })
      syncFrost(pixelW / width)
      // clips not drawn by this frame are paused
      videos.settle()
    }
    // hidden during an export, which draws its own overlay frame by frame: the preview is redrawn once it ends
    const schedule = () => {
      if (!raf && !disposed && !exporting()) raf = requestAnimationFrame(draw)
    }
    // an export or a batch starts: the canvas is emptied, and the clips paused as a last draw would have done
    let hidden = exporting()
    const syncHidden = () => {
      const now = exporting()
      if (now === hidden) return
      hidden = now
      if (!now) return schedule()
      cancelAnimationFrame(raf)
      raf = 0
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      syncFrost(1)
      videos.settle()
    }

    scheduleRef.current = schedule

    // dragging a photo card or a text: the pointer is taken only when it starts on one (the 3D view keeps the rest)
    const stage = canvas.parentElement
    const pointAt = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      // user units are CSS pixels of the canvas, whatever transform the page puts on it
      return { x: (e.clientX - r.left) * (canvas.clientWidth / r.width), y: (e.clientY - r.top) * (canvas.clientHeight / r.height) }
    }
    const pickable = (e: PointerEvent) => {
      if (useAppStore.getState().playback.playing || exporting()) return undefined
      const at = pointAt(e)
      return boxAt(boxes, at.x, at.y)
    }
    let drag: { id: string; pointerId: number; from: { x: number; y: number }; box: DrawnWidget; end(): void } | null = null
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !stage) return
      const box = pickable(e)
      if (!box) return
      const id = box.id.slice(box.id.indexOf(':') + 1)
      useAppStore.getState().setFilmSelection(id)
      e.stopPropagation()
      e.preventDefault()
      stage.setPointerCapture(e.pointerId)
      // one undo step for the whole drag
      drag = { id, pointerId: e.pointerId, from: pointAt(e), box, end: getSettingsHistory().beginGesture() }
    }
    const onMove = (e: PointerEvent) => {
      if (!stage) return
      if (!drag) {
        stage.style.cursor = pickable(e) ? 'move' : ''
        return
      }
      if (e.pointerId !== drag.pointerId) return
      const { settings } = useAppStore.getState()
      const text = drag.box.id.startsWith('text:') ? settings.film.texts.find((t) => t.id === drag!.id) : undefined
      const media = text ? undefined : settings.film.media.find((m) => m.id === drag!.id)
      const item = text ?? media
      if (!item) return
      const at = pointAt(e)
      const size = { width: canvas.clientWidth, height: canvas.clientHeight }
      const { box, from } = drag
      const free = offsetFor(item.anchor, size, settings.video.margins === false ? EDGE_MARGIN : SAFE_MARGIN, { ...box, x: box.x + at.x - from.x, y: box.y + at.y - from.y })
      editFilm((f) => ({ film: text ? updateText(f, text.id, { free }) : updateMedia(f, item.id, { free }) }), { step: false })
    }
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return
      stage?.releasePointerCapture(e.pointerId)
      drag.end()
      drag = null
    }
    stage?.addEventListener('pointerdown', onDown, { capture: true })
    stage?.addEventListener('pointermove', onMove)
    stage?.addEventListener('pointerup', onUp)
    stage?.addEventListener('pointercancel', onUp)

    const unsubscribe = useAppStore.subscribe((state, prev) => {
      if (
        state.playback.progress !== prev.playback.progress ||
        state.playback.timeS !== prev.playback.timeS ||
        state.playback.playing !== prev.playback.playing ||
        state.playback.speed !== prev.playback.speed ||
        state.settings !== prev.settings ||
        state.tracks !== prev.tracks
      ) {
        schedule()
      }
    })
    const unsubscribeWeather = useWeatherStore.subscribe((state, prev) => {
      if (state.series !== prev.series || state.status !== prev.status || state.stages !== prev.stages) schedule()
    })
    const unsubscribeLandmarks = useLandmarkStore.subscribe((state, prev) => {
      if (state.landmarks !== prev.landmarks) schedule()
    })
    // the OpenStreetMap credit also follows the water, forest and glacier polygons and the highlighted region
    const unsubscribeWater = useWaterStore.subscribe((state, prev) => {
      if (state.polygons !== prev.polygons) schedule()
    })
    const unsubscribeForest = useForestStore.subscribe((state, prev) => {
      if (state.polygons !== prev.polygons) schedule()
    })
    const unsubscribeGlacier = useGlacierStore.subscribe((state, prev) => {
      if (state.polygons !== prev.polygons) schedule()
    })
    const unsubscribeRegion = useRegionStore.subscribe((state, prev) => {
      if (state.region !== prev.region) schedule()
    })
    const unsubscribeExport = useExportStore.subscribe(syncHidden)
    // the export store is idle for a moment between two films of a batch: the batch keeps the preview hidden
    const unsubscribeBatch = useBatchStore.subscribe(syncHidden)
    const unsubscribeSound = useMusicPreview.subscribe(schedule)
    const unsubscribePhotos = bitmaps.subscribe(schedule)
    const unsubscribeVideos = videos.subscribe(schedule)
    // size changes, including a devicePixelRatio change (browser zoom, moving to another screen)
    const observer = new ResizeObserver(schedule)
    observer.observe(canvas)
    window.addEventListener('resize', schedule)
    loadOverlayFonts().then(() => {
      fontsReady = true
      schedule()
    })
    schedule()

    return () => {
      logos.dispose()
      disposed = true
      cancelAnimationFrame(raf)
      scheduleRef.current = () => {}
      stage?.removeEventListener('pointerdown', onDown, { capture: true })
      stage?.removeEventListener('pointermove', onMove)
      stage?.removeEventListener('pointerup', onUp)
      stage?.removeEventListener('pointercancel', onUp)
      drag?.end()
      if (stage) stage.style.cursor = ''
      unsubscribe()
      unsubscribeWeather()
      unsubscribeLandmarks()
      unsubscribeWater()
      unsubscribeForest()
      unsubscribeGlacier()
      unsubscribeRegion()
      unsubscribeExport()
      unsubscribeBatch()
      unsubscribeSound()
      unsubscribePhotos()
      unsubscribeVideos()
      videos.settle()
      observer.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  return (
    <>
      <div ref={frostRef} className="pointer-events-none" aria-hidden="true" />
      <canvas ref={canvasRef} className="pointer-events-none size-full" aria-hidden="true" />
    </>
  )
}
