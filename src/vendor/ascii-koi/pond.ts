// Water surface simulation: a damped wave height-field on a character grid. Pure math and
// typed arrays, no DOM, so it runs in a browser, a terminal renderer or a test.

// water surface: amplitude bucket -> glyph codepoint; color by intensity AND sign
// (crest = bright cyan, trough = deep blue) for clear wave color contrast.
export const WATER_CP = [0x20, 0xb7 /*·*/, 0x2d9 /*˙*/, 0x7e /*~*/, 0x2248 /*≈*/];
// [patch] Three palettes so the scene follows the host theme: ink keeps the
// original ink-green pond, and the two paper sheets each get their own wash —
// lavender paper takes a violet ink, warm paper takes a sepia one. A single
// "light" palette would have printed violet water on a cream page.
export type WaterMode = "dark" | "lavender" | "paper";
const CREST_DARK = ["#0e2329", "#2f6b7a", "#52a0b6", "#86d6ec", "#cdf2ff"];
const TROUGH_DARK = ["#0e2329", "#1d3c55", "#274f72", "#2c5f8c", "#356fa6"];
const BG_DARK = "#030c0d";
// [patch] The paper sheets keep the *night* water hue instead of inventing a
// violet one: the ripple the pointer draws is the same blue in both themes, it
// is only the ramp direction that flips. On ink a crest is the bright thing and
// a trough is dark; on paper a crest has to be the ink and the trough the wash,
// otherwise the peak of the splash is the one part that disappears into the
// sheet. Hue is held, lightness is mirrored.
const CREST_LAVENDER = ["#c2d6e0", "#6fb2c9", "#3d92b2", "#1f7396", "#12587a"];
const TROUGH_LAVENDER = ["#c2d6e0", "#93b8c9", "#6d99b0", "#4e7d96", "#35637e"];
const BG_LAVENDER = "#ebe7ee";
const CREST_PAPER = ["#cdd9df", "#77b5c9", "#4593ae", "#23748f", "#145a76"];
const TROUGH_PAPER = ["#cdd9df", "#9abcca", "#74a0b2", "#55809a", "#3b6681"];
const BG_PAPER = "#f7f5f1";
// Ambient surface glyphs — xiao.sh's calm-water tone field uses `x + ; :`, not
// the ripple glyphs. Both arrays are indexed by tone band (0 = strongest), and
// in the source site band 0 is `x`. The ramp is neutral grey, *not* ink-green:
// xiao.sh's own table is `["#181818","#242424","#343434","#4c4c4c"]` registered
// darkest-last, so `x` carries #4c4c4c and `:` the faint #181818. Tinting it
// green (or flipping the order so `;` is brightest) is what made this theme's
// water read as teal lawn instead of the source site's quiet grey water.
// Two ambient glyph sets, both four tone bands (0 = strongest). `classic` is
// xiao.sh's older `x + ; :` field — what this theme has shipped since v1.0.0.
// `braille` is the newer site's `⠿ ⠶ ⠒ ⠂` dot field (app.js: Li). A live binding
// so a settings change can swap the field without reloading the page; the
// renderer rebuilds its glyph table through setWaterGlyphs().
export type AmbientGlyphs = "classic" | "braille";
const AMBIENT_CP_CLASSIC = [0x78 /* x */, 0x2b /* + */, 0x3b /* ; */, 0x3a /* : */];
const AMBIENT_CP_BRAILLE = [0x283f /* ⠿ */, 0x2836 /* ⠶ */, 0x2812 /* ⠒ */, 0x2802 /* ⠂ */];
export let AMBIENT_CP = AMBIENT_CP_CLASSIC;
export function setAmbientGlyphs(kind: AmbientGlyphs): void {
  AMBIENT_CP = kind === "braille" ? AMBIENT_CP_BRAILLE : AMBIENT_CP_CLASSIC;
}
const AMBIENT_DARK = ["#4c4c4c", "#343434", "#242424", "#181818"];
// On a light sheet the calm field is barely a texture: a dense field of
// visible `x` out-shouts the metrics, so these sit only a step or two off the
// paper. It carries the water's tint — a grey ramp on a blue pond reads as dust.
// The faintest band (`:`) is fully transparent: the glyph writes no pixel at
// all, so it melts into the veiled sheet exactly. Matching a computed hex to
// the browser's alpha compositing is off by 1/255 on some sheets; transparency
// cannot drift when the paper or veil alpha changes.
// Both paper sheets use a dark-to-near-floor ramp measured against the sheet
// *after* the veil (lavender #b9c9d5, paper #c4d4d9). The old bands sat above
// their floor — especially paper's — which turned the calm field into a sheet
// of white `;:` specks; every band is now at or below the floor, so the water
// reads as clear ink rather than froth. Same rule as komari-asciiterm.
const AMBIENT_LAVENDER = ["#a6c0ce", "#b6cad5", "#c5d5dd", "transparent"];
const AMBIENT_PAPER = ["#b1cbd2", "#bccdd3", "#c1d2d7", "transparent"];
// [patch] Water seen through a slot — the empty half of a meter. The calm field
// is deliberately almost the same colour as the sheet, which is right for a
// background but wrong for a 14-cell window: inside a bar the water has to be
// legible, so a pane gets its own ramp, a step deeper than the field it sits in.
const PANE_DARK = ["#4a90a6", "#44869b", "#3e7c90", "#387285"];
const PANE_LAVENDER = ["#5a8aa2", "#6390a8", "#6c96ad", "#759cb2"];
const PANE_PAPER = ["#68919f", "#7098a5", "#789eab", "#80a4b1"];
// ESM live bindings: importers read the current palette on each frame.
export let WATER_CREST_HEX = CREST_DARK;
export let WATER_TROUGH_HEX = TROUGH_DARK;
export let POND_BG_HEX = BG_DARK;
export let AMBIENT_HEX = AMBIENT_DARK;
// [patch] How solid the koi are drawn. On ink they are the only bright thing on
// the plane, so they stay at 1; on paper a full-strength body is a black slab
// lying across the metrics, so they read through the water instead.
export let SCENE_ALPHA = 1;
// [patch] The pane ramp above, kept as a live binding for the same reason as the
// rest: the renderer reads it per frame, not once at boot.
export let PANE_HEX = PANE_DARK;
// [patch] Is the water in a meter's empty half its own water, or the pond's?
// `own` keeps the deeper ramp above, so a bar stays legible on a sheet where the
// calm field is almost invisible. `normal` points PANE_HEX at the ambient ramp
// instead: the slot then holds exactly the water that surrounds it, and only the
// fill `▆` and the brackets still mark where the bar is.
export type PaneMode = "normal" | "own";
export let PANE_MODE: PaneMode = "own";
// [patch] The body of the water. On ink the floor *is* the water, so there is
// nothing to paint; on paper the sheet is the paper, which left a white koi with
// nothing to sit on — it had been recoloured to ink for exactly that reason.
// A translucent wash over the sheet gives the pond a colour of its own, and the
// fish can go back to being white.
export let WATER_VEIL: string | null = null;
const VEIL_LAVENDER = "rgba(58, 124, 150, 0.28)";
const VEIL_PAPER = "rgba(58, 124, 150, 0.27)";
// [patch] White koi on a pale sheet need an edge the sheet cannot give them: a
// soft dark shadow under the glyph is what turns `#` into a fish instead of a
// hole punched in the paper.
export let SCENE_SHADOW: string | null = null;
// [patch] Host-tunable strength. Everything above is the *look* of a theme; the
// strength of it (how loud the surface is, how solid the koi are) is a taste
// call, so it is a setting rather than a constant. The multiplier fades a colour
// toward the water floor (t<1) or deepens it past the ramp (t>1).
export type PondTuning = { water: number; koi: number };
let BASE_CREST = CREST_DARK;
let BASE_TROUGH = TROUGH_DARK;
let BASE_AMBIENT = AMBIENT_DARK;
let BASE_PANE = PANE_DARK;
let BASE_BG = BG_DARK;
let BASE_SCENE = 1;
let TUNING: PondTuning = { water: 1, koi: 1 };

const parse = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function toward(hex: string, floor: string, t: number): string {
  // A transparent ambient band has no RGB to interpolate: keep it transparent
  // at any surface strength instead of letting parse() produce #NaNNaNNaN.
  if (t === 1 || hex === "transparent") return hex;
  const [r1, g1, b1] = parse(hex);
  const [r2, g2, b2] = parse(floor);
  const ch = (a: number, b: number) => Math.max(0, Math.min(255, Math.round(b + (a - b) * t)));
  return `#${[ch(r1, r2), ch(g1, g2), ch(b1, b2)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function setPondTuning(next: Partial<PondTuning>): void {
  TUNING = { ...TUNING, ...next };
  const { water, koi } = TUNING;
  const f = (list: string[]) => list.map((c) => toward(c, BASE_BG, water));
  WATER_CREST_HEX = water === 1 ? BASE_CREST : f(BASE_CREST);
  WATER_TROUGH_HEX = water === 1 ? BASE_TROUGH : f(BASE_TROUGH);
  AMBIENT_HEX = water === 1 ? BASE_AMBIENT : f(BASE_AMBIENT);
  // `normal` hands the slot the pond's own water; `own` keeps the deeper ramp,
  // which still scales with the surface so it stays one step under it at any
  // strength instead of drifting lighter than the water around it.
  PANE_HEX = PANE_MODE === "normal" ? AMBIENT_HEX : water === 1 ? BASE_PANE : f(BASE_PANE);
  SCENE_ALPHA = Math.max(0, Math.min(1, BASE_SCENE * koi));
}

/** Does the water in a meter's empty half follow the pond, or keep its own ink? */
export function setPaneMode(mode: PaneMode): void {
  if (mode === PANE_MODE) return;
  PANE_MODE = mode;
  setPondTuning({});
}

export function setWaterTheme(mode: WaterMode): void {
  const dark = mode === "dark";
  BASE_CREST = dark ? CREST_DARK : mode === "paper" ? CREST_PAPER : CREST_LAVENDER;
  BASE_TROUGH = dark ? TROUGH_DARK : mode === "paper" ? TROUGH_PAPER : TROUGH_LAVENDER;
  BASE_AMBIENT = dark ? AMBIENT_DARK : mode === "paper" ? AMBIENT_PAPER : AMBIENT_LAVENDER;
  BASE_BG = dark ? BG_DARK : mode === "paper" ? BG_PAPER : BG_LAVENDER;
  BASE_SCENE = dark ? 1 : 0.92;
  POND_BG_HEX = BASE_BG;
  WATER_VEIL = dark ? null : mode === "paper" ? VEIL_PAPER : VEIL_LAVENDER;
  PANE_HEX = dark ? PANE_DARK : mode === "paper" ? PANE_PAPER : PANE_LAVENDER;
  BASE_PANE = PANE_HEX;
  SCENE_SHADOW = dark ? null : "rgba(26, 52, 68, 0.42)";
  setPondTuning({});
}

// cursor splash tuning: a pointer move and a pointer press
export const MOVE_AMP = 2.2;
export const DOWN_AMP = 6;
export const SPLASH_CAP = 64;

// wave amplitude -> glyph bucket (0 = calm/space)
export function waterBucket(a: number): number {
  return a < 0.07 ? 0 : a > 0.6 ? 4 : a > 0.32 ? 3 : a > 0.16 ? 2 : 1;
}

// Wave-propagation hot loop. Plain JS: the JIT vectorises this tight typed-array loop.
// Writes the next field into `prev` from `cur`'s neighbours; caller swaps.
// Anisotropic: horizontal coupling 4x vertical (character cells are ~2:1 tall) so a
// ripple renders as a circle on screen instead of a vertical ellipse.
function waveStep(cur: Float32Array, prev: Float32Array, w: number, h: number, damp: number): void {
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const i = row + x;
      prev[i] = (0.75 * cur[i] - prev[i] + 0.5 * (cur[i - 1] + cur[i + 1]) + 0.125 * (cur[i - w] + cur[i + w])) * damp;
    }
  }
}

// The water: `cols` x `rows` cells of wave height. Splashes queue and land on the next
// wave step; `disturb` lands at once (for callers that run inside a step).
export class Pond {
  readonly W: number;
  readonly H: number;
  // pointer cell: ripples come from the renderer; `steer` turns swimmers away from it
  mouse: { x: number; y: number } | null = null;
  private splashes: { x: number; y: number; amp: number }[] = [];
  private hCur: Float32Array;
  private hPrev: Float32Array;
  private waveAcc = 0;

  constructor(cols: number, rows: number) {
    this.W = Math.max(10, cols);
    this.H = Math.max(6, rows);
    this.hCur = new Float32Array(this.W * this.H);
    this.hPrev = new Float32Array(this.W * this.H);
  }

  // wave heights, W×H cell space (post-swap current buffer)
  get field(): Float32Array {
    return this.hCur;
  }

  // queue a splash at cell coords; capped so a fast cursor can't stockpile energy
  splash(x: number, y: number, amp: number): void {
    if (this.splashes.length < SPLASH_CAP) this.splashes.push({ x, y, amp });
  }

  // push the surface down at a cell right now; edge cells are fixed
  disturb(x: number, y: number, amp: number): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 1 || yi < 1 || xi >= this.W - 1 || yi >= this.H - 1) return;
    this.hCur[yi * this.W + xi] -= amp;
  }

  // Steer a swimmer away from the pointer: push `target` (where it heads next) out from a
  // pointer within reach. Positions are in cells across and half-cells down (2 per row,
  // as on a half-block raster). Returns true when the pointer startled the swimmer.
  steer(target: { x: number; y: number }, x: number, y: number): boolean {
    const m = this.mouse;
    if (!m) return false;
    const dx = x - m.x;
    const dy = y - m.y * 2;
    const d = Math.hypot(dx, dy);
    if (d >= 24 || d <= 0.001) return false;
    const f = (24 - d) * 0.5;
    target.x += (dx / d) * f;
    target.y += (dy / d) * f;
    return true;
  }

  // Advance the water on a fixed 30Hz clock: the stencil's wave speed and damping are
  // per-step, so stepping per frame would tie ripple physics to fps. `onTick` runs after
  // each wave step (queued splashes already landed), for wakes that follow the step clock.
  // deltaMs is clamped at 100ms so a resumed background tab does not explode the waves.
  step(deltaMs: number, onTick?: () => void): void {
    this.waveAcc += Math.min(deltaMs, 100);
    let steps = 0;
    while (this.waveAcc >= 33 && steps < 4) {
      this.waveAcc -= 33;
      steps += 1;
      const cur = this.hCur;
      const prev = this.hPrev;
      waveStep(cur, prev, this.W, this.H, 0.93);
      this.hCur = prev;
      this.hPrev = cur;
      const q = this.splashes;
      for (let i = 0; i < q.length; i += 1) this.disturb(q[i].x, q[i].y, q[i].amp);
      q.length = 0;
      onTick?.();
    }
    if (this.waveAcc >= 33) this.waveAcc = 0; // stalled — drop the backlog
  }
}
