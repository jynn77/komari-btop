import { useEffect, useRef } from "react"
import { startKoi } from "@/lib/koi"

export function PondBackground({ show, follow, charMode }: {
  show: boolean
  follow: boolean
  charMode?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!show || !canvas.current) return
    return startKoi(canvas.current, { followMouse: follow, charMode })
  }, [show, follow, charMode])
  if (!show) return null
  return <canvas ref={canvas} className="pond-canvas" aria-hidden />
}
