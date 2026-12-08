/**
 * Shared character grid. In full-character mode the DOM text layer and the
 * pond canvas must agree on exactly the same cell origin and size, otherwise
 * the text-avoidance mask clears the wrong cells. xiao.sh solves this by
 * measuring a 100-glyph probe and driving both layers from --cw / --lh.
 */
export type CharMetrics = { cw: number; lh: number; font: string; plot: number }

/** xiao.sh uses 14px/19px: one grid row is exactly one text line. */
export const GRID_LINE = 19
const FALLBACK_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

let measured = false
let current: CharMetrics = { cw: 8.4, lh: GRID_LINE, font: FALLBACK_FONT, plot: 1 }

function monoFont(): string {
  if (typeof getComputedStyle === "undefined") return FALLBACK_FONT
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim()
  return raw || FALLBACK_FONT
}

/** Measure once and publish --cw / --lh / --plot-x on :root. Safe to call repeatedly. */
export function measureCharGrid(): CharMetrics {
  const font = monoFont()
  let cw = current.cw
  let plot = 1
  if (typeof document !== "undefined") {
    const style = `position:absolute;visibility:hidden;white-space:pre;font:14px/${GRID_LINE}px ${font}`
    const probe = document.createElement("span")
    probe.textContent = "0".repeat(100)
    probe.style.cssText = style
    document.body.appendChild(probe)
    const w = probe.getBoundingClientRect().width / 100
    probe.remove()
    if (w > 0) cw = w

    // Braille is missing from most terminal fonts, so the browser falls back per
    // glyph: on Windows that fallback advances 10.5px at 14px while a cell is
    // 8.4px. Every plot row then laid out 25% wider than its box — the newest
    // samples were clipped at the right edge, and each column sat further off the
    // grid than the one before, which reads as the graph drifting as it goes
    // right. Measure the real advance and let CSS squash the row back onto the
    // grid, so the fix also holds on machines whose fallback differs.
    if (cw > 0) {
      const dots = document.createElement("span")
      dots.textContent = "⠿".repeat(50)
      dots.style.cssText = style
      document.body.appendChild(dots)
      const bw = dots.getBoundingClientRect().width / 50
      dots.remove()
      if (bw > 0) plot = cw / bw
    }
  }
  current = { cw, lh: GRID_LINE, font, plot }
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--cw", `${cw}px`)
    document.documentElement.style.setProperty("--lh", `${GRID_LINE}px`)
    document.documentElement.style.setProperty("--plot-x", `${plot.toFixed(5)}`)
  }
  measured = true
  return current
}

/** Lazy on first read, so the canvas can measure before React finishes layout. */
export function charMetrics(): CharMetrics {
  if (!measured) measureCharGrid()
  return current
}
