import { describe, expect, it } from 'vitest'
import { boxAt, DRAGGABLE_ID, offsetFor, resizedBox } from './dragPlacement'
import { layoutWidgets, SAFE_MARGIN } from './draw'
import { OVERLAY_ANCHORS } from './settings'

const size = { width: 1000, height: 600 }
// a style's structure leaves a smaller area than the safe one
const area = { x: 80, y: 50, w: 700, h: 450 }
const safe = { w: size.width * (1 - 2 * SAFE_MARGIN), h: size.height * (1 - 2 * SAFE_MARGIN) }

describe('boxAt', () => {
  const boxes = [
    { id: 'media:a', x: 0, y: 0, w: 100, h: 100 },
    { id: 'text:b', x: 50, y: 50, w: 100, h: 100 },
    { id: 'weather', x: 0, y: 0, w: 1000, h: 600 },
  ]
  it('picks the box drawn last where they overlap, and ignores the widgets of the settings', () => {
    expect(boxAt(boxes, 70, 70)?.id).toBe('text:b')
    expect(boxAt(boxes, 10, 10)?.id).toBe('media:a')
    expect(boxAt(boxes, 500, 500)).toBeUndefined()
  })
})

describe('DRAGGABLE_ID', () => {
  it('names the cards, texts and logos, not the other widgets', () => {
    expect(['media:a', 'text:b', 'logo0', 'logo12'].every((id) => DRAGGABLE_ID.test(id))).toBe(true)
    expect(['weather', 'text', 'logo', 'title'].some((id) => DRAGGABLE_ID.test(id))).toBe(false)
  })
})

describe('offsetFor', () => {
  it.each(OVERLAY_ANCHORS)('%s: the offset puts the box back where it was measured, as layoutWidgets applies it', (anchor) => {
    const item = { anchor, width: 120, height: 80 }
    const [at] = layoutWidgets([{ ...item, offset: { x: 0.1 * safe.w, y: 0.2 * safe.h } }], size, 10, area)
    const free = offsetFor(anchor, size.width, area, safe, { x: at.x, y: at.y, w: item.width, h: item.height })
    expect(free.x).toBeCloseTo(0.1, 3)
    expect(free.y).toBeCloseTo(0.2, 3)
    const [back] = layoutWidgets([{ ...item, offset: { x: free.x * safe.w, y: free.y * safe.h } }], size, 10, area)
    expect(back.x).toBeCloseTo(at.x, 0)
    expect(back.y).toBeCloseTo(at.y, 0)
  })

  it('keeps the box inside the safe area', () => {
    const free = offsetFor('top-left', size.width, area, safe, { x: -500, y: 9999, w: 100, h: 50 })
    const [at] = layoutWidgets([{ anchor: 'top-left', width: 100, height: 50, offset: { x: free.x * safe.w, y: free.y * safe.h } }], size, 10, area)
    expect(at.x).toBeCloseTo(area.x, 0)
    expect(at.y).toBeCloseTo(area.y + area.h - 50, 0)
  })
})

describe('resizedBox', () => {
  const box = { x: 100, y: 100, w: 200, h: 100 }
  const corner = { x: 300, y: 200 }
  it('scales with the distance from the top-left corner, clamped', () => {
    expect(resizedBox(1, box, corner, corner)).toEqual({ size: 1, w: 200, h: 100 })
    expect(resizedBox(1, box, corner, { x: 500, y: 300 })).toEqual({ size: 2, w: 400, h: 200 })
    expect(resizedBox(1, box, corner, { x: 200, y: 150 })?.size).toBe(0.5)
    expect(resizedBox(1, box, corner, { x: 5000, y: 5000 })?.size).toBe(2)
    expect(resizedBox(1, box, corner, { x: 101, y: 100 })?.size).toBe(0.2)
  })
  it('does nothing from a degenerate start', () => {
    expect(resizedBox(1, box, { x: 100, y: 100 }, corner)).toBeNull()
  })
})
