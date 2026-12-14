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
  /** Surface / koi strength multipliers (1 = the palette's own look). */
  water?: number
  koi?: number
  /** Water inside a meter's empty half: the pond's own (`normal`) or deeper ink (`own`). */
  paneMode?: "normal" | "own"
  /** Narrow-screen `no_koi`: draw the water field but no swimmers. */
  hideKoi?: boolean
  /** Ambient water field: xiao.sh's older `x + ; :` or the newer braille dots. */
  waterGlyphs?: "classic" | "braille"
  /** Draw the lily pads and flower on the pond (default false). */
  showLily?: boolean
  /** Overall koi size multiplier (default 1). */
  koiSize?: number
}

export function startKoi(canvas: HTMLCanvasElement, options: KoiOptions = {}): () => void {
  let stopped = false
  let handle: PondHandle | null = null
  let mask: CharMask | null = null
  const cleanups: (() => void)[] = []
  const { followMouse = false, charMode = false, water = 1, koi = 1, paneMode = "own", hideKoi = false, waterGlyphs = "classic", showLily = false, koiSize = 1 } = options

  void loadEngine().then((mod) => {
    if (stopped) return
    // The palette follows the document, it is not hardcoded: the water and the
    // koi used to be built from the dark palette whatever the page said, so on
    // paper they came out near-black and then got dimmed — the pond read as a
    // smudge and the fish vanished. The glyph tables are snapshots of the
    // palette, so they have to be rebuilt on every swap, not just once: a theme
    // change that only re-read the colours left grey characters on white.
    const readMode = (): "dark" | "lavender" | "paper" => {
      const root = document.documentElement
      if (root.dataset.mode !== "light") return "dark"
      return root.dataset.tone === "paper" ? "paper" : "lavender"
    }
    const applyTheme = () => {
      const mode = readMode()
      mod.setKoiTheme(mode)
      mod.setWaterTheme(mode)
      mod.setPaneMode(paneMode)
      mod.setPondTuning({ water, koi })
      mod.setAmbientGlyphs(waterGlyphs)
      // The glyph tables snapshot AMBIENT_CP, so setAmbientGlyphs must come
      // before this rebuild — otherwise a glyph switch leaves the old field.
      mod.setWaterGlyphs()
    }
    applyTheme()
    const themeWatch = new MutationObserver(applyTheme)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-tone"] })
    cleanups.push(() => themeWatch.disconnect())

    if (charMode) {
      const root = document.querySelector<HTMLElement>(".terminal-shell")
      if (root) mask = new CharMask(root, canvas, charMetrics())
    }

    handle = mod.mountPond(canvas, {
      // The koi are one more layer of text. At full size their `#` blocks are
      // the only large shapes on the plane, which is what makes them read as
      // fish at all — shrunken they turn into confetti between the glyphs.
      // A plain Pond has no `cell()` layer, so the renderer paints only the
      // surface glyphs: narrow-screen `no_koi` keeps the water, drops the fish.
      scene: hideKoi
        ? (cols, rows) => new mod.Pond(cols, rows)
        : (cols, rows) => {
            const sim = new mod.KoiSim(cols, rows, (cols < 64 ? 0.6 : charMode ? 1 : 1.1) * koiSize)
            sim.showLily = showLily
            return sim
          },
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
    for (const fn of cleanups) fn()
    handle?.destroy()
    handle = null
    mask?.destroy()
    mask = null
  }
}
