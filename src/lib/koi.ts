/** xiao.sh-style koi pond, mounted behind the terminal UI. */
import type { PondHandle } from "@/vendor/ascii-koi/index.js"
import { charMetrics } from "./charGrid"
import { CharMask } from "./charMask"

let engine: Promise<typeof import("@/vendor/ascii-koi/index.js")> | null = null
const loadEngine = () =>
  (engine ??= import("@/vendor/ascii-koi/index.js").catch((e: unknown) => {
    engine = null
    throw e
  }))

export function preloadKoi() {
  loadEngine().catch(() => {})
}

export type KoiOptions = {
  followMouse?: boolean
  /** Full-character mode: content and water share one character grid. */
  charMode?: boolean
}

export function startKoi(canvas: HTMLCanvasElement, options: KoiOptions = {}): () => void {
  let stopped = false
  let handle: PondHandle | null = null
  let mask: CharMask | null = null
  const { followMouse = false, charMode = false } = options

  void loadEngine().then((mod) => {
    if (stopped) return
    mod.setKoiTheme(true)
    mod.setWaterTheme(true)
    mod.setWaterGlyphs()

    if (charMode) {
      const root = document.querySelector<HTMLElement>(".terminal-shell")
      if (root) mask = new CharMask(root, canvas, charMetrics())
    }

    handle = mod.mountPond(canvas, {
      // The koi are one more layer of text. At full size their `#` blocks are
      // the only large shapes on the plane, which is what makes them read as
      // fish at all — shrunken they turn into confetti between the glyphs.
      scene: (cols, rows) => new mod.KoiSim(cols, rows, cols < 64 ? 0.6 : charMode ? 1 : 1.1),
      className: "koi",
      fps: 30,
      maxDpr: 1.5,
      ripples: true,
      ambient: 1,
      ignore: 'a, button, input, textarea, select, label, [role="button"], [data-pond-ignore]',
      followMouse,
      ...(mask
        ? {
            grid: () => charMetrics(),
            charMask: mask,
          }
        : {}),
    })
  })
  return () => {
    stopped = true
    handle?.destroy()
    handle = null
    mask?.destroy()
    mask = null
  }
}
