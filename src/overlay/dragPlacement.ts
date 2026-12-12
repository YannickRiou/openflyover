/**
 * Placing a photo card or a text of the timeline with the mouse on the preview: what is under the pointer, and the
 * « Position libre » that puts a box where the pointer leaves it. Pure; `OverlayCanvas` wires the pointer to it.
 */
import { WIDGET_SIZE_MAX, WIDGET_SIZE_MIN, type OverlayAnchor, type WidgetOffset } from './settings'
import type { Rect } from './structures'

/** The ids of the draggable boxes: `media:<id>` (a photo card), `text:<id>` (a text of the timeline), `logo<n>` (a logo of the overlay). */
export const DRAGGABLE_ID = /^(media:|text:|logo\d+$)/

/** The draggable box under the point: the last one drawn when several overlap. */
export function boxAt<B extends Rect & { id: string }>(boxes: readonly B[], x: number, y: number): B | undefined {
  return boxes.findLast((b) => DRAGGABLE_ID.test(b.id) && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
}

/**
 * The offset (`layoutWidgets`: share of the safe area, positive towards the inside of the frame from the anchor's edge,
 * downwards from the middle row) that puts a box with its top-left corner at (box.x, box.y), the corner first kept
 * inside `area` (where `layoutWidgets` placed it); `safe` is the safe area the shares are of, `width` the frame's.
 */
export function offsetFor(anchor: OverlayAnchor, width: number, area: Rect, safe: { w: number; h: number }, box: Rect): WidgetOffset {
  const left = area.x
  const right = area.x + area.w
  const top = area.y
  const bottom = area.y + area.h
  const x = Math.max(left, Math.min(box.x, right - box.w))
  const y = Math.max(top, Math.min(box.y, bottom - box.h))
  const [row, column] = anchor === 'center' ? ['middle', 'center'] : anchor.split('-')
  const dx = column === 'left' ? x - left : column === 'right' ? right - box.w - x : x - (width / 2 - box.w / 2)
  const dy = row === 'top' ? y - top : row === 'bottom' ? bottom - box.h - y : y - ((top + bottom) / 2 - box.h / 2)
  // rounded to a thousandth: a short value in the project file, far below a pixel
  const round = (v: number) => Math.round(v * 1000) / 1000
  return { x: round(dx / safe.w), y: round(dy / safe.h) }
}

/**
 * Resizing by the bottom-right handle: the size multiplier follows the distance from the box's top-left corner to the
 * pointer (1 at the press), clamped; the box is taken to scale with it, which is enough to keep its corner in place.
 */
export function resizedBox(size0: number, box: Rect, start: { x: number; y: number }, pointer: { x: number; y: number }): { size: number; w: number; h: number } | null {
  const d0 = Math.hypot(start.x - box.x, start.y - box.y)
  if (d0 < 1 || size0 <= 0) return null
  const size = Math.round(Math.max(WIDGET_SIZE_MIN, Math.min(WIDGET_SIZE_MAX, (size0 * Math.hypot(pointer.x - box.x, pointer.y - box.y)) / d0)) * 100) / 100
  return { size, w: (box.w * size) / size0, h: (box.h * size) / size0 }
}
