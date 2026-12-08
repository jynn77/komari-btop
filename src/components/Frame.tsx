import type { ReactNode } from "react"

// The frame is drawn with actual characters, never a CSS border: a long run of
// `─` clipped by overflow gives a rule of the exact width the panel happens to
// have, at every viewport, without a single pixel of layout maths.
const RULE = "─".repeat(400)

export function Frame({ title, sub, right, children, className = "", dim = false }: {
  title: string
  /** Muted text after the title, e.g. the CPU model. */
  sub?: ReactNode
  /** Right-aligned head content, e.g. a percentage or a hint. */
  right?: ReactNode
  children: ReactNode
  className?: string
  /** Offline / inactive panels fade their frame instead of shouting. */
  dim?: boolean
}) {
  return (
    <section className={`frame ${className}`} data-dim={dim ? "on" : undefined}>
      <header className="frame-head">
        <span className="frame-mark">┌─</span>
        <span className="frame-title">{title}</span>
        {sub ? <span className="frame-sub">{sub}</span> : null}
        <span className="frame-rule" aria-hidden>{RULE}</span>
        {right ? <span className="frame-right">{right}</span> : null}
        <span className="frame-mark">─┐</span>
      </header>
      <div className="frame-body">{children}</div>
      <footer className="frame-foot">
        <span className="frame-mark">└</span>
        <span className="frame-rule" aria-hidden>{RULE}</span>
        <span className="frame-mark">┘</span>
      </footer>
    </section>
  )
}
