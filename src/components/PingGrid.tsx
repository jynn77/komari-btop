import { useMemo, useRef } from "react"
import type { ThemeHistory } from "@/lib/komari"
import { carryForward, blockTier } from "@/lib/latency"
import { useCharCols } from "@/lib/useCols"
import { latency } from "@/lib/format"

// Low, wide blocks: the strip is a floor of small marks, not a row of columns,
// so it never competes with the meter glyphs in the table above it.
const GLYPH: Record<string, string> = { none: "·", ok: "▂", warn: "▃", hot: "▄", timeout: "▅" }

type Row = {
  id: string
  name: string
  cells: { ch: string; tone: string; depth: number }[]
  current: number | null
  loss: number | undefined
}

export function PingGrid({ history, loading }: { history: ThemeHistory | null; loading?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const cols = useCharCols(ref, 13)

  const rows = useMemo<Row[]>(() => {
    if (!history) return []
    const probes = history.probes ?? {}
    const byTask = new Map<string, (number | null)[]>()
    for (const point of history.ping) {
      const key = String(point.task_id)
      const list = byTask.get(key) ?? []
      list.push(point.latency)
      byTask.set(key, list)
    }
    const ids = Object.keys(probes).length ? Object.keys(probes) : [...byTask.keys()]
    return ids.map((id) => {
      const series = byTask.get(id) ?? []
      // One mark per cell across the whole strip: a 1h window with minute
      // samples is 60 readings for ~120 cells, and leaving the right half empty
      // made the strip look like it had stopped recording.
      const tail = series.length <= cols
        ? Array.from({ length: cols }, (_, i) => series[Math.round((i * (series.length - 1)) / Math.max(1, cols - 1))] ?? null)
        : series.slice(-cols)
      const typical = (() => {
        const measured = series.filter((v): v is number => typeof v === "number" && v > 0).sort((a, b) => a - b)
        return measured.length ? measured[Math.floor(measured.length / 2)] : null
      })()
      const { slots } = carryForward(tail)
      return {
        id,
        name: probes[id] ?? `probe ${id}`,
        cells: slots.map((v) => {
          const { tone, depth } = blockTier(v, typical)
          return { ch: GLYPH[tone] ?? "·", tone, depth }
        }),
        current: [...series].reverse().find((v) => typeof v === "number") ?? null,
        loss: history.loss?.[id],
      }
    })
  }, [history, cols])

  const empty = !rows.length
  return (
    <div className="ping" ref={ref}>
      {empty ? (
        <div className="ping-empty t-mut">
          {loading ? "reading probe records…" : "no probe tasks configured"}
        </div>
      ) : (
        rows.map((row) => (
          <div className="ping-row" key={row.id}>
            <span className="ping-name">{row.name}</span>
            <span className="ping-strip" aria-hidden>
              {row.cells.map((cell, i) => (
                <span key={i} data-tone={cell.tone} data-depth={cell.depth}>{cell.ch}</span>
              ))}
            </span>
            <span className="ping-now">{latency(row.current)}</span>
            <span className="ping-loss">{row.loss === undefined ? "--" : `${row.loss.toFixed(1)}%`}</span>
          </div>
        ))
      )}
    </div>
  )
}
