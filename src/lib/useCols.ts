import { useEffect, useState, type RefObject } from "react"
import { charMetrics } from "./charGrid"

/**
 * How many character cells fit in an element. A plot can only be drawn in whole
 * cells, so its width comes from measurement, not from a CSS percentage: the
 * glyph count has to match the box exactly or the right edge frays.
 */
export function useCharCols(ref: RefObject<HTMLElement | null>, reserve = 0): number {
  const [cols, setCols] = useState(24)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const { cw } = charMetrics()
      const width = el.clientWidth
      if (!width || !cw) return
      setCols(Math.max(6, Math.floor(width / cw) - reserve))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, reserve])
  return cols
}

/** How many text rows fit in an element — used by plots that fill their panel. */
export function useCharRows(ref: RefObject<HTMLElement | null>): number {
  const [rows, setRows] = useState(4)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const { lh } = charMetrics()
      if (!lh) return
      setRows(Math.max(2, Math.floor(el.clientHeight / lh)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return rows
}
