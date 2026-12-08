import { useEffect, useState } from "react"
import { history } from "@/lib/api"
import type { ThemeHistory, ThemePoint } from "@/lib/komari"

export type MetricsHistory = { metrics: ThemePoint[]; step: number }

/** Re-poll interval for a node's stored series; live rates come from the socket. */
const REFRESH_MS = 30_000

/**
 * One node's stored metrics. Used for the plots — the socket only carries the
 * current frame, so the shape of the last hour has to be fetched.
 */
export function useMetricsHistory(id: number | null, enabled: boolean): MetricsHistory | null {
  const [data, setData] = useState<MetricsHistory | null>(null)
  useEffect(() => {
    if (!enabled || id === null) return
    let alive = true
    setData(null)
    const load = () => {
      history<MetricsHistory>(`/nodes/${id}/metrics?hours=1&series=metrics`, true)
        .then((h) => { if (alive) setData(h) })
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [id, enabled])
  return data
}

/** One node's ping records for the selected window. */
export function usePingHistory(id: number | null, hours: number, enabled: boolean): { data: ThemeHistory | null; loading: boolean } {
  const [data, setData] = useState<ThemeHistory | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!enabled || id === null) return
    let alive = true
    setLoading(true)
    setData(null)
    history<ThemeHistory>(`/nodes/${id}/metrics?hours=${hours}&series=ping`, true)
      .then((h) => { if (alive) setData(h) })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [id, hours, enabled])
  return { data, loading }
}
