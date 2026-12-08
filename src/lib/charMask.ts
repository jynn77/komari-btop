/**
 * Text-avoidance mask for full-character mode.
 *
 * Ported from the technique used on xiao.sh: walk every text node in the
 * content layer, convert each word's client rect into character-grid cells,
 * mark them occupied, then dilate into a halo. The pond renderer skips
 * occupied cells entirely, so the water characters flow *around* the words
 * instead of sitting behind them. Rebuilt only when the DOM changes.
 */
import { type CharMetrics } from "./charGrid"

/** 0 = open water, 1 = text (clear), 2 = halo (dim / data-tinted). */
export const CELL_WATER = 0
export const CELL_TEXT = 1
export const CELL_HALO = 2
/**
 * A pane is a hole the *design* makes on purpose: the empty half of a meter.
 * Water is drawn there at full strength with its own ramp, so a bar reads as a
 * slot cut into the pond instead of a faded progress track.
 */
export const CELL_PANE = 3

const GAP_FILL = 2 // bridge runs of blank cells shorter than this between words
const HALO_SPAN = 1 // dim water characters this many cells either side of a word

/** Tone carried by halo cells near a node row: 0 neutral, 1 ok, 2 warn, 3 hot, 4 offline. */
export type CharTone = 0 | 1 | 2 | 3 | 4

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export class CharMask {
  mask = new Uint8Array(0)
  tones = new Uint8Array(0)
  /**
   * 1 where a blank run lies between two *different* elements — a column gutter.
   * Water stays at full strength and is never haloed or bridged there, so the
   * channel between columns does not depend on how the text edges round into
   * the grid (that rounding drifts with viewport width).
   */
  open = new Uint8Array(0)
  cols = 0
  rows = 0

  /** Per cell: which element painted it (`0` = none). Used to tell a gutter
   *  between two columns from the spacing inside one label. */
  private owner = new Int32Array(0)

  private dirty = true
  private metrics: CharMetrics
  private root: HTMLElement
  private canvas: HTMLCanvasElement
  private observer: MutationObserver | null = null
  private resizeObserver: ResizeObserver | null = null
  private raf = 0
  private lastBuild = 0

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, metrics: CharMetrics) {
    this.root = root
    this.canvas = canvas
    this.metrics = metrics
    this.observer = new MutationObserver(() => this.invalidate())
    this.observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true })
    this.resizeObserver = new ResizeObserver(() => this.invalidate())
    this.resizeObserver.observe(root)
    addEventListener("resize", this.invalidate)
    addEventListener("scroll", this.invalidate, { passive: true })
    addEventListener("input", this.invalidate, true)
    document.fonts?.ready?.then(() => this.invalidate()).catch(() => {})
  }

  setMetrics(m: CharMetrics) {
    this.metrics = m
    this.invalidate()
  }

  invalidate = () => {
    this.dirty = true
  }

  destroy() {
    this.observer?.disconnect()
    this.resizeObserver?.disconnect()
    removeEventListener("resize", this.invalidate)
    removeEventListener("scroll", this.invalidate)
    removeEventListener("input", this.invalidate, true)
    cancelAnimationFrame(this.raf)
    this.observer = null
    this.resizeObserver = null
  }

  /** Called from the render loop; cheap unless something actually changed. */
  refresh(cols: number, rows: number, now: number): void {
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols
      this.rows = rows
      this.mask = new Uint8Array(cols * rows)
      this.tones = new Uint8Array(cols * rows)
      this.open = new Uint8Array(cols * rows)
      this.owner = new Int32Array(cols * rows)
      this.dirty = true
    }
    if (!this.dirty || now - this.lastBuild < 90) return
    this.dirty = false
    this.lastBuild = now
    this.build()
  }

  private build() {
    const { cols, rows } = this
    const { cw, lh } = this.metrics
    const mask = this.mask
    const tones = this.tones
    const owner = this.owner
    mask.fill(CELL_WATER)
    tones.fill(0)
    this.open.fill(0)
    owner.fill(0)
    if (!cols || !rows || !cw || !lh) return

    // Elements are numbered as they are painted, so a cell can be traced back to
    // the node that owns it. Only identity matters — never the value.
    let seq = 0
    const ids = new Map<Element, number>()
    const idOf = (el: Element | null): number => {
      if (!el) return 0
      let v = ids.get(el)
      if (v === undefined) {
        v = ++seq
        ids.set(el, v)
      }
      return v
    }

    const base = this.canvas.getBoundingClientRect()
    const mark = (r: DOMRect, tone: CharTone = 0, from: Element | null = null) => {
      if (r.width <= 0.5 || r.height <= 0.5) return
      const left = Math.max(r.left, base.left)
      const right = Math.min(r.right, base.right)
      const top = Math.max(r.top, base.top)
      const bottom = Math.min(r.bottom, base.bottom)
      if (right - left <= 0.5 || bottom - top <= 0.5) return
      const id = idOf(from)
      const x0 = clamp(Math.floor((left - base.left + cw * 0.25) / cw), 0, cols - 1)
      const x1 = clamp(Math.floor((right - base.left - cw * 0.25) / cw), 0, cols - 1)
      const y0 = clamp(Math.floor((top - base.top + lh * 0.25) / lh), 0, rows - 1)
      const y1 = clamp(Math.floor((bottom - base.top - lh * 0.25) / lh), 0, rows - 1)
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const i = y * cols + x
          mask[i] = CELL_TEXT
          owner[i] = id
          if (tone) tones[i] = tone
        }
      }
    }

    // 1. Every word in the content layer, measured with Range so wrapped lines
    //    and inline spans each get their own rect. Rects are clamped to the
    //    text's own host box: a clipped rule (a 400-char `─` run) must not
    //    punch a hole across the whole viewport.
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    // A plot's empty cells are U+2800 (braille blank). That code point is not
    // Unicode whitespace, so a plain /\S+/ counts the whole plot box as text and
    // clears the water behind the empty half of the graph — treat it as blank.
    const words = /[^\s\u2800]+/g
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue
      if (!text || !/[^\s\u2800]/.test(text)) continue
      const host = node.parentElement
      const hb = host?.getBoundingClientRect()
      const tone = (host?.closest<HTMLElement>("[data-char-tone]")?.dataset.charTone ?? "0") as CharTone | "0"
      const t = (Number(tone) || 0) as CharTone
      words.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = words.exec(text))) {
        range.setStart(node, m.index)
        range.setEnd(node, m.index + m[0].length)
        for (const rect of range.getClientRects()) {
          const c = hb
            ? new DOMRect(
                Math.max(rect.left, hb.left),
                Math.max(rect.top, hb.top),
                Math.min(rect.right, hb.right) - Math.max(rect.left, hb.left),
                Math.min(rect.bottom, hb.bottom) - Math.max(rect.top, hb.top),
              )
            : rect
          mark(c, t, host)
        }
      }
    }

    // 2. Inputs have no text nodes; reserve the width of their value/placeholder.
    for (const input of this.root.querySelectorAll<HTMLInputElement>("input")) {
      const text = input.value || input.placeholder || ""
      const r = input.getBoundingClientRect()
      mark(new DOMRect(r.x, r.y, Math.min(r.width, (text.length + 1) * cw), r.height), 0, input)
    }

    // 3. Blocks that paint their own glyph grid (the character globe) reserve
    //    their whole box, otherwise the water threads between their cells.
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-char-block]")) {
      mark(el.getBoundingClientRect(), 0, el)
    }

    // 4. Any remaining element that still paints a background or a border is
    //    solid, so the water must clear behind it too.
    for (const el of this.root.querySelectorAll<HTMLElement>("*")) {
      const s = el.style
      const opaque = (s.background && s.background !== "transparent") ||
        (s.backgroundColor && s.backgroundColor !== "transparent") || !!s.border
      if (opaque) mark(el.getBoundingClientRect(), 0, el)
    }

    // 4b. Panes: the empty half of a meter is a window, not a gap. It overrides
    //     the halo (the fill's halo must not eat the water it frames), but never
    //     the text itself.
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-water-pane]")) {
      const r = el.getBoundingClientRect()
      if (r.width <= 0.5 || r.height <= 0.5) continue
      // `mark()` pads every word by a quarter cell so glyph edges are not clipped.
      // That padding would eat the first and last cell of a pane, which is exactly
      // the cell the waterline is measured against — so a pane maps on its own
      // bounds and wins over text: a glyph behind a thin bracket is invisible, a
      // missing cell of water is not.
      const x0 = clamp(Math.round((r.left - base.left) / cw), 0, cols - 1)
      const x1 = clamp(Math.round((r.right - base.left) / cw) - 1, 0, cols - 1)
      const y0 = clamp(Math.floor((r.top - base.top + lh * 0.25) / lh), 0, rows - 1)
      const y1 = clamp(Math.floor((r.bottom - base.top - lh * 0.25) / lh), 0, rows - 1)
      if (x1 < x0) continue
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) mask[y * cols + x] = CELL_PANE
      }
    }

    // 4c. Gutters. A blank run framed by two *different* elements is the gap
    //     between columns; one inside a single element is the spacing of a label
    //     ("42 %"). Run length cannot tell them apart: `mark()` pads every word
    //     by a quarter cell and then floors into the grid, so a 3-cell column gap
    //     shows up as 2 or 3 blank cells depending on where the text edge lands —
    //     which drifts with viewport width. Ownership survives that rounding, so
    //     the channel between columns keeps its water at every width.
    const open = this.open
    const solid = (v: number) => v === CELL_TEXT || v === CELL_PANE
    for (let y = 0; y < rows; y += 1) {
      const off = y * cols
      let left = 0
      let x = 0
      while (x < cols) {
        if (solid(mask[off + x])) {
          left = owner[off + x]
          x += 1
          continue
        }
        let end = x
        while (end < cols && !solid(mask[off + end])) end += 1
        const right = end < cols ? owner[off + end] : 0
        if (left && right && left !== right) {
          for (let k = x; k < end; k += 1) open[off + k] = 1
        }
        x = end
      }
    }

    // 5. Dilate: fill short gaps between words on the same line, and add a
    //    2-cell halo on either side. Halo cells inherit the row's data tone so
    //    node load can tint the water next to the row. Gutters are left alone:
    //    at 0.74 alpha over ink they read as nothing at all, and a channel that
    //    disappears is worse than no channel.
    for (let y = 0; y < rows; y += 1) {
      const off = y * cols
      let last = -1
      for (let x = 0; x < cols; x += 1) {
        if (mask[off + x] !== CELL_TEXT) continue
        if (!open[off + x] && x - last - 1 <= GAP_FILL) {
          for (let k = Math.max(0, last + 1); k < x; k += 1) {
            if (!open[off + k]) mask[off + k] ||= CELL_HALO
          }
        }
        for (let k = Math.max(0, x - HALO_SPAN); k <= Math.min(cols - 1, x + HALO_SPAN); k += 1) {
          if (!open[off + k]) mask[off + k] ||= CELL_HALO
        }
        last = x
      }
      // spread the tone across the whole line's halo
      let rowTone: CharTone = 0
      for (let x = 0; x < cols; x += 1) {
        if (tones[off + x]) { rowTone = Math.max(rowTone, tones[off + x]) as CharTone; break }
      }
      if (rowTone) {
        for (let x = 0; x < cols; x += 1) {
          if (mask[off + x] === CELL_HALO) tones[off + x] = rowTone
        }
      }
    }
  }
}
