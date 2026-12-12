/**
 * Placing a photo card or a text of the timeline with the mouse on the preview: what is under the pointer, and the
 * « Position libre » that puts a box where the pointer leaves it. Pure; `OverlayCanvas` wires the pointer to it.
 */
import type { DrawnWidget } from './draw'
import type { OverlayAnchor, WidgetOffset } from './settings'

/** The ids `drawOverlay` gives the draggable boxes: `media:<id>` (a photo card) and `text:<id>` (a text of the timeline). */
export const DRAGGABLE_ID = /^(media|text):/

/** The draggable box under the point: the last one drawn when several overlap. */
export function boxAt(boxes: readonly DrawnWidget[], x: number, y: number): DrawnWidget | undefined {
  return boxes.findLast((b) => DRAGGABLE_ID.test(b.id) && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
}

/**
 * The offset (`layoutWidgets`: share of the safe area, positive towards the inside of the frame from the anchor's edge,
 * downwards from the middle row) that puts a box of this size with its top-left corner at (x, y), the corner first
 * kept inside the safe area.
 */
export function offsetFor(anchor: OverlayAnchor, size: { width: number; height: number }, margin: number, box: { x: number; y: number; w: number; h: number }): WidgetOffset {
  const left = size.width * margin
  const right = size.width * (1 - margin)
  const top = size.height * margin
  const bottom = size.height * (1 - margin)
  const x = Math.max(left, Math.min(box.x, right - box.w))
  const y = Math.max(top, Math.min(box.y, bottom - box.h))
  const [row, column] = anchor === 'center' ? ['middle', 'center'] : anchor.split('-')
  const dx = column === 'left' ? x - left : column === 'right' ? right - box.w - x : x - (size.width / 2 - box.w / 2)
  const dy = row === 'top' ? y - top : row === 'bottom' ? bottom - box.h - y : y - ((top + bottom) / 2 - box.h / 2)
  const safeW = size.width * (1 - 2 * margin)
  const safeH = size.height * (1 - 2 * margin)
  // rounded to a thousandth: a short value in the project file, far below a pixel
  const round = (v: number) => Math.round(v * 1000) / 1000
  return { x: round(dx / safeW), y: round(dy / safeH) }
}
