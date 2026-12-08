/**
 * Shared character grid. In full-character mode the DOM text layer and the
 * pond canvas must agree on exactly the same cell origin and size, otherwise
 * the text-avoidance mask clears the wrong cells. xiao.sh solves this by
 * measuring a 100-glyph probe and driving both layers from --cw / --lh.
 */
export type CharMetrics = { cw: number; lh: number; font: string }

/** xiao.sh uses 14px/19px: one grid row is exactly one text line. */
export const GRID_LINE = 19
const FALLBACK_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

let measured = false
let current: CharMetrics = { cw: 8.4, lh: GRID_LINE, font: FALLBACK_FONT }

function monoFont(): string {
  if (typeof getComputedStyle === "undefined") return FALLBACK_FONT
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim()
  return raw || FALLBACK_FONT
}

/** Measure once and publish --cw / --lh on :root. Safe to call repeatedly. */
export function measureCharGrid(): CharMetrics {
  const font = monoFont()
  let cw = current.cw
  if (typeof document !== "undefined") {
    const probe = document.createElement("span")
    probe.textContent = "0".repeat(100)
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:14px/${GRID_LINE}px ${font}`
    document.body.appendChild(probe)
    const w = probe.getBoundingClientRect().width / 100
    probe.remove()
    if (w > 0) cw = w
  }
  current = { cw, lh: GRID_LINE, font }
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--cw", `${cw}px`)
    document.documentElement.style.setProperty("--lh", `${GRID_LINE}px`)
  }
  measured = true
  return current
}

/** Lazy on first read, so the canvas can measure before React finishes layout. */
export function charMetrics(): CharMetrics {
  if (!measured) measureCharGrid()
  return current
}
