import { useMemo, useRef } from "react"
import { braille, plotRuns } from "@/lib/braille"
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
  const runs = useMemo(() => plotRuns(braille(values, cols, height, max)), [values, cols, height, max])
  const labels = useMemo(() => {
    if (!axis) return []
    const f = format ?? ((v: number) => `${Math.round(v)}%`)
    const marks: string[] = Array.from({ length: height }, () => "")
    if (height <= 0) return marks
    // A label on every row turns the gutter into a wall of numbers, so only the
    // quarter stops are marked. Each stop snaps to the row whose value is
    // nearest, which keeps the numbers round (100 / 75 / 50 / 25 / 0) instead of
    // inheriting whatever the box height happens to divide into.
    const stops = height >= 9 ? [1, 0.75, 0.5, 0.25, 0] : height >= 5 ? [1, 0.5, 0] : [1, 0]
    for (const frac of stops) {
      const row = Math.min(height - 1, Math.max(0, Math.round((1 - frac) * (height - 1))))
      if (!marks[row]) marks[row] = f(height === 1 ? max : max * frac)
    }
    return marks
  }, [axis, height, max, format])

  return (
    <div className="plot" ref={ref} data-tone={tone}>
      {axis ? <div className="plot-axis">{labels.map((l, i) => <span key={i}>{l}</span>)}</div> : null}
      <div className="plot-body">
        {runs.map((line, i) => (
          <span className="plot-row" key={i} data-depth={height - 1 - i}>
            {line.map((run) => (
              <b key={run.at} style={{ left: `calc(var(--cw) * ${run.at})` }}>{run.text}</b>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}
