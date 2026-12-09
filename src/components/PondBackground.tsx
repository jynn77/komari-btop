import { useEffect, useRef } from "react"
import { startKoi } from "@/lib/koi"

/** Settings are words; the engine wants a multiplier. */
const KOI_STRENGTH: Record<string, number> = { off: 0, faint: 0.45, normal: 1, bold: 1.55 }
const WATER_STRENGTH: Record<string, number> = { faint: 0.45, normal: 1, bold: 1.55 }

export function PondBackground({ show, follow, charMode, water = "normal", koi = "normal", pane = "own", hideKoi = false }: {
  show: boolean
  follow: boolean
  charMode?: boolean
  water?: string
  koi?: string
  /** Water in a meter's empty half: "normal" = the pond's own, "own" = deeper ink. */
  pane?: string
  /** Narrow-screen `no_koi`: keep the water, drop the swimmers. */
  hideKoi?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const waterK = WATER_STRENGTH[water] ?? 1
  const koiK = KOI_STRENGTH[koi] ?? 1
  const paneMode = pane === "normal" ? "normal" : "own"
  useEffect(() => {
    if (!show || !canvas.current) return
    return startKoi(canvas.current, { followMouse: follow, charMode, water: waterK, koi: koiK, paneMode, hideKoi })
  }, [show, follow, charMode, waterK, koiK, paneMode, hideKoi])
  if (!show) return null
  return <canvas ref={canvas} className="pond-canvas" aria-hidden />
}
