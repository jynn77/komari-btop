import { meterGlyphs } from "@/lib/braille"

/**
 * A segmented meter, the btop way: bracketed cells, filled run then track.
 * The tier is carried on the element so CSS can pick the ink (normal / warn
 * above 65 / alert above 85) without the component knowing the palette.
 */
export function Meter({ value, width = 8, showValue = false, className = "" }: {
  value: number
  width?: number
  /** Appends the rounded percentage, right-aligned in 4 cells. */
  showValue?: boolean
  className?: string
}) {
  const pct = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0))
  const { fill, track, tier } = meterGlyphs(pct, width)
  return (
    <span className={`meter ${className}`} data-tier={tier}>
      <span className="meter-bracket">[</span>
      <span className="meter-fill">{fill}</span>
      <span className="meter-track" data-water-pane>{track}</span>
      <span className="meter-bracket">]</span>
      {showValue ? <b className="meter-value">{Math.round(pct)}%</b> : null}
    </span>
  )
}
