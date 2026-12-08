/**
 * Character-based plotting. Everything the theme draws as a "graph" is a run of
 * braille or block glyphs on the same mono grid as the text around it — there
 * is no canvas anywhere, so a plot can never drift off the cell origin.
 */

// Braille cell: two dot columns of four rows. Bit layout (Unicode 8-dot):
// left column top→bottom = 1,2,3,7 → 0x01,0x02,0x04,0x40
// right column top→bottom = 4,5,6,8 → 0x08,0x10,0x20,0x80
const DOTS = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
]
const BLANK = 0x2800

/** Resample a series to exactly `n` points, averaging buckets or interpolating. */
function resample(values: readonly number[], n: number): number[] {
  if (n <= 0) return []
  if (values.length === 0) return Array.from({ length: n }, () => 0)
  if (values.length === n) return [...values]
  if (values.length < n) {
    // Fewer samples than cells: stretch the series across the whole width.
    // (Padding the left edge with the first sample made the graph look like a
    // flat line that only started two thirds of the way across.)
    const step = (values.length - 1) / (n - 1 || 1)
    return Array.from({ length: n }, (_, i) => {
      const at = i * step
      const lo = Math.floor(at)
      const hi = Math.min(values.length - 1, lo + 1)
      const t = at - lo
      return values[lo] * (1 - t) + values[hi] * t
    })
  }
  const out = Array.from<number>({ length: n })
  const bucket = values.length / n
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * bucket)
    const to = Math.max(from + 1, Math.floor((i + 1) * bucket))
    let sum = 0
    for (let j = from; j < to; j++) sum += values[j]
    out[i] = sum / (to - from)
  }
  return out
}

/**
 * Braille plot: `cols` glyph cells wide, `rows` text lines tall (so the picture
 * is 2*cols × 4*rows dots). Returns one string per text line, all exactly `cols`
 * characters wide. Empty cells are U+2800 (braille blank) rather than spaces —
 * same font as the dots, so a run of them has one advance — and the renderer
 * skips them entirely, painting only the runs that carry dots. See `plotRuns`.
 */
export function braille(values: readonly number[], cols: number, rows: number, max = 100): string[] {
  const width = Math.max(0, Math.floor(cols))
  const height = Math.max(0, Math.floor(rows))
  if (!width || !height) return []
  const dots = height * 4
  const fill = resample(values, width * 2).map((v) => {
    const ratio = max > 0 ? v / max : 0
    return Math.round(Math.min(1, Math.max(0, ratio)) * dots)
  })
  const lines: string[] = []
  for (let r = 0; r < height; r++) {
    let line = ""
    for (let c = 0; c < width; c++) {
      let bits = 0
      for (let col = 0; col < 2; col++) {
        const columnFill = fill[c * 2 + col] ?? 0
        for (let d = 0; d < 4; d++) {
          if (dots - (r * 4 + d) <= columnFill) bits |= DOTS[col][d]
        }
      }
      line += String.fromCharCode(BLANK + bits)
    }
    lines.push(line)
  }
  return lines
}

/** A stretch of cells that carries dots, starting at cell `at`. */
export type PlotRun = { at: number; text: string }

/**
 * Split each row into the runs that actually paint dots.
 *
 * Braille rarely ships in a terminal font, so the dots come from a fallback
 * whose advance (~10.5px at 14px) is wider than the cell grid (8.4px), while a
 * space still advances 8.4px. One row mixing both drifts a little further off
 * the grid with every column and the tail runs past the box — the graph looked
 * sheared towards the top-right. Keeping every run separate lets the renderer
 * place it at its own cell offset and scale it back to exactly one cell per
 * glyph, so the columns line up whatever the fallback turns out to be.
 */
export function plotRuns(lines: readonly string[]): PlotRun[][] {
  const blank = String.fromCharCode(BLANK)
  return lines.map((line) => {
    const runs: PlotRun[] = []
    let start = -1
    for (let i = 0; i <= line.length; i += 1) {
      const filled = i < line.length && line[i] !== blank
      if (filled && start < 0) start = i
      if (!filled && start >= 0) {
        runs.push({ at: start, text: line.slice(start, i) })
        start = -1
      }
    }
    return runs
  })
}

const RAMPS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"]

/** One-line block sparkline, `width` glyphs wide (used inside table rows). */
export function blocks(values: readonly number[], width: number, max = 100): string {
  if (width <= 0) return ""
  const points = resample(values, width)
  return points
    .map((v) => {
      const ratio = max > 0 ? Math.min(1, Math.max(0, v / max)) : 0
      return RAMPS[Math.min(RAMPS.length - 1, Math.max(0, Math.round(ratio * (RAMPS.length - 1))))]
    })
    .join("")
}

/**
 * Vertical meter: filled cells, a track, and the load ramp the theme uses
 * everywhere — calm / cool (>=50) / warn (>=65) / hot (>=85).
 *
 * `▆` is the only glyph: the lower three-quarters of a cell, so a run of them
 * reads as one solid bar with a flat base and leaves a sliver of sky above it —
 * unlike `█`/`░`, which fill the cell and turned the meters into heavy blocks
 * that swallowed the water. The empty part of the track is the same glyph in a
 * much dimmer ink, so the bar keeps a constant width.
 */
const METER_CELL = "\u2586"
// [patch] The empty part of a meter is open water, not a dimmed block: the cell
// is left blank, so the pond behind the bar shows through and the bar reads as a
// tank holding a water level. The character mask only claims non-space cells, so
// a blank track is exactly the hole the water needs.
const METER_TRACK = " "

export function meterGlyphs(value: number, width: number): { fill: string; track: string; tier: number } {
  const pct = Math.min(100, Math.max(0, value))
  const cells = Math.round((pct / 100) * width)
  return {
    fill: METER_CELL.repeat(cells),
    track: METER_TRACK.repeat(Math.max(0, width - cells)),
    tier: pct >= 85 ? 3 : pct >= 65 ? 2 : pct >= 50 ? 1 : 0,
  }
}
