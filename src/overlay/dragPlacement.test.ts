import { describe, expect, it } from 'vitest'
import { boxAt, offsetFor } from './dragPlacement'
import { layoutWidgets, SAFE_MARGIN } from './draw'
import { OVERLAY_ANCHORS } from './settings'

const size = { width: 1000, height: 600 }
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

describe('offsetFor', () => {
  it.each(OVERLAY_ANCHORS)('%s: the offset puts the box back where it was measured, as layoutWidgets applies it', (anchor) => {
    const item = { anchor, width: 120, height: 80 }
    const [at] = layoutWidgets([{ ...item, offset: { x: 0.1 * safe.w, y: 0.2 * safe.h } }], size, 10)
    const free = offsetFor(anchor, size, SAFE_MARGIN, { x: at.x, y: at.y, w: item.width, h: item.height })
    expect(free.x).toBeCloseTo(0.1, 3)
    expect(free.y).toBeCloseTo(0.2, 3)
    const [back] = layoutWidgets([{ ...item, offset: { x: free.x * safe.w, y: free.y * safe.h } }], size, 10)
    expect(back.x).toBeCloseTo(at.x, 0)
    expect(back.y).toBeCloseTo(at.y, 0)
  })

  it('keeps the box inside the safe area', () => {
    const free = offsetFor('top-left', size, SAFE_MARGIN, { x: -500, y: 9999, w: 100, h: 50 })
    const [at] = layoutWidgets([{ anchor: 'top-left', width: 100, height: 50, offset: { x: free.x * safe.w, y: free.y * safe.h } }], size, 10)
    expect(at.x).toBeCloseTo(size.width * SAFE_MARGIN, 0)
    expect(at.y).toBeCloseTo(size.height * (1 - SAFE_MARGIN) - 50, 0)
  })
})
