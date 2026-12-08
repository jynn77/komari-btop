import { useMemo, useRef } from "react"
import { braille } from "@/lib/braille"
import { useCharCols, useCharRows } from "@/lib/useCols"

/**
 * A braille plot sized to its box in whole characters. The axis gutter is part
 * of the same grid, so the numbers line up with the text rows beside them.
 */
export function BraillePlot({ values, rows = 4, max = 100, tone = "accent", axis = true, format }: {
  values: readonly number[]
  /** Text lines the plot occupies (each holds four dot rows); "auto" fills the box. */
  rows?: number | "auto"
  max?: number
  tone?: "accent" | "cool" | "warn" | "hot" | "mute"
  axis?: boolean
  format?: (value: number) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const cols = useCharCols(ref, axis ? 5 : 0)
  const fitted = useCharRows(ref)
  const height = rows === "auto" ? fitted : rows
  const lines = useMemo(() => braille(values, cols, height, max), [values, cols, height, max])
  const labels = useMemo(() => {
    if (!axis) return []
    const f = format ?? ((v: number) => `${Math.round(v)}%`)
    // A label on every row turns the gutter into a wall of numbers; mark the
    // top, the bottom and three stops between them, and leave the rest blank so
    // the rows still line up with the plot beside them.
    const stops = new Set([0, Math.round((height - 1) * 0.25), Math.round((height - 1) * 0.5), Math.round((height - 1) * 0.75), height - 1])
    return Array.from({ length: height }, (_, i) => (stops.has(i)
      ? f(height === 1 ? max : max * (1 - i / (height - 1)))
      : ""))
  }, [axis, height, max, format])

  return (
    <div className="plot" ref={ref} data-tone={tone}>
      {axis ? <div className="plot-axis">{labels.map((l, i) => <span key={i}>{l}</span>)}</div> : null}
      <div className="plot-body">
        {lines.map((line, i) => (
          <span className="plot-row" key={i} data-depth={height - 1 - i}>{line}</span>
        ))}
      </div>
    </div>
  )
}
