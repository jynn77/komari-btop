// Canvas renderer: draws a scene (the water, or water plus whatever swims in it) as
// monospace glyphs on a canvas, sized to its box, driven by the pointer.
import { AMBIENT_CP, AMBIENT_HEX, DOWN_AMP, MOVE_AMP, PANE_HEX, POND_BG_HEX, Pond, SCENE_ALPHA, SCENE_SHADOW, WATER_CP, WATER_CREST_HEX, WATER_TROUGH_HEX, WATER_VEIL, waterBucket } from "./pond.ts";
import { AmbientField } from "./ambient.ts";

// one glyph and its CSS color; scenes return shared instances, so a frame allocates nothing
export type Glyph = { readonly ch: string; readonly color: string };

// Anything the renderer can draw: a wave field plus an optional layer over it.
export interface Scene {
  readonly W: number;
  readonly H: number;
  readonly field: Float32Array;
  mouse?: { x: number; y: number } | null;
  // [patch] Scene implementations that can chase the pointer (KoiSim) expose
  // this; the renderer forwards MountOptions.followMouse on every scene build.
  followMouse?: boolean;
  splash(x: number, y: number, amp: number): void;
  // [patch] Click-to-chase: a scene that chases (KoiSim) receives the click cell.
  chaseTo?(x: number, y: number): void;
  step(deltaMs: number): void;
  // the glyph a cell shows above the water, or null for open water
  cell?(x: number, y: number): Glyph | null;
}

// [patch] Full-character mode: the host supplies a text-avoidance mask plus
// an optional shared character grid, so DOM text and canvas glyphs land on the
// exact same cells. `refresh` is called once per drawn frame and self-throttles.
export interface CharMaskLike {
  mask: Uint8Array
  tones: Uint8Array
  /** 1 where a halo cell belongs to a blank run wide enough to be a channel. */
  open: Uint8Array
  cols: number
  rows: number
  refresh(cols: number, rows: number, now: number): void
}
export interface GridMetrics { cw: number; lh: number; font: string }

// [patch] Halo cells (water immediately around a word) are dimmed, and tinted
// by the node row they belong to: 1 ok, 2 warn, 3 hot, 4 offline.
const HALO_COLORS = ["", "#3f7a58", "#8a5a28", "#8f4230", "#4a5750"]
const HALO_ALPHA = 0.74
// [patch] Scene glyphs (the koi) are drawn at full strength on ink. Dimming
// them made them read as debris in the water; on paper the reverse is true, so
// the alpha lives with the palette (pond.ts SCENE_ALPHA) and follows the theme.

export interface MountOptions {
  // glyph size in CSS px (default 14)
  fontSize?: number;
  // row height as a multiple of fontSize (default 1.2)
  lineHeight?: number;
  fontFamily?: string;
  // canvas fill behind the glyphs (default the pond floor, "#030c0d"); "transparent" clears
  background?: string;
  // pointer input: splashes, and swimmers steer away from the pointer (default true)
  interactive?: boolean;
  // draw the waves; off by default, so the surface stays clear (default false)
  ripples?: boolean;
  // draw one still frame and never animate (default: the prefers-reduced-motion setting)
  reducedMotion?: boolean;
  // builds the scene for a grid; called again on every resize (default: plain water)
  scene?: (cols: number, rows: number) => Scene;
  // [patch] Most frames drawn a second; 0 for every display frame.
  fps?: number;
  // [patch] Highest device pixel ratio drawn at (default 2), or a function read on each resize.
  maxDpr?: number | (() => number);
  // [patch] CSS class put on the canvas, so the host page can style it like its other scenes.
  className?: string;
  // [patch] CSS selector for clickable elements the pointer splashes ignore, so
  // moving over cards/buttons doesn't splash behind them (matches the pond scene).
  ignore?: string;
  // [patch] Ambient surface tones: faint, slowly drifting `·˙~≈` on otherwise
  // calm water, as on the source site. 0 disables (default); >0 is the density.
  ambient?: number;
  // [patch] Koi scene: when true the fish circle the pointer instead of being
  // startled away. Host-configurable (theme setting `koi_follow`). Default false.
  followMouse?: boolean;
  // [patch] Shared character grid from the DOM text layer. When set, the canvas
  // uses these exact cell metrics instead of measuring its own font.
  grid?: () => GridMetrics;
  // [patch] Text-avoidance mask. Water glyphs are cleared under words and dimmed
  // in a halo around them, so content and animation share one plane.
  charMask?: CharMaskLike;
}

export interface PondHandle {
  destroy(): void;
}

// [patch] Water glyphs are rebuilt on a palette switch (see setWaterGlyphs).
let CREST: Glyph[] = WATER_CP.map((cp, b) => ({ ch: String.fromCharCode(cp), color: WATER_CREST_HEX[b] }));
let TROUGH: Glyph[] = WATER_CP.map((cp, b) => ({ ch: String.fromCharCode(cp), color: WATER_TROUGH_HEX[b] }));
export function setWaterGlyphs(): void {
  CREST = WATER_CP.map((cp, b) => ({ ch: String.fromCharCode(cp), color: WATER_CREST_HEX[b] }));
  TROUGH = WATER_CP.map((cp, b) => ({ ch: String.fromCharCode(cp), color: WATER_TROUGH_HEX[b] }));
  // [patch] Ambient uses xiao.sh's own `x + ; :` glyphs on its neutral grey
  // ramp, band for band (`x` #4c4c4c down to `:` #181818) — every band draws,
  // so calm water is a dense field rather than scattered dots.
  AMBIENT = AMBIENT_CP.map((cp, i) => ({ ch: String.fromCharCode(cp), color: AMBIENT_HEX[i] }));
  PANE = AMBIENT_CP.map((cp, i) => ({ ch: String.fromCharCode(cp), color: PANE_HEX[i] }));
}
// [patch] Ambient surface glyphs — xiao.sh's `x + ; :` on the neutral grey
// ramp. Band 0 (calm) draws the strongest tone, so the whole field is populated.
let AMBIENT: Glyph[] = AMBIENT_CP.map((cp, i) => ({ ch: String.fromCharCode(cp), color: AMBIENT_HEX[i] }));
// [patch] The same `x + ; :` field in the pane ink — water inside a meter.
let PANE: Glyph[] = AMBIENT_CP.map((cp, i) => ({ ch: String.fromCharCode(cp), color: PANE_HEX[i] }));
const STILL_MS = 6000; // a reduced-motion still shows the scene this far in (koi have swum in)

// Mount on a <canvas>, or on any element (a canvas is added that fills it). The grid follows
// the box size; drawing pauses while the canvas is off-screen or the tab is hidden.
export function mountPond(target: HTMLElement, options: MountOptions = {}): PondHandle {
  const fontSize = options.fontSize ?? 14;
  let lineH = fontSize * (options.lineHeight ?? 1.2);
  const font = `${fontSize}px ${options.fontFamily ?? "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"}`;
  // [patch] Read the floor colour at draw time. POND_BG_HEX is a live binding that
  // setWaterTheme() swaps with the palette; caching it here left a dark floor under
  // the light scene until the canvas was remounted (dark floor + pale fish = odd).
  const background = () => options.background ?? POND_BG_HEX;
  const makeScene = (cols: number, rows: number): Scene => {
    const build: (c: number, r: number) => Scene = options.scene ?? ((c: number, r: number) => new Pond(c, r));
    const s = build(cols, rows);
    if (options.followMouse !== undefined) s.followMouse = options.followMouse;
    return s;
  };
  const reduced = options.reducedMotion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const ripples = options.ripples ?? false;

  const own = !(target instanceof HTMLCanvasElement);
  const canvas = own ? document.createElement("canvas") : (target as HTMLCanvasElement);
  if (own) {
    canvas.style.cssText = "display:block;width:100%;height:100%;";
    target.appendChild(canvas);
  }
  // [patch] Add, never replace: the host page styles the canvas with its own
  // class (.pond-canvas here) to fill the viewport. Assigning className wiped
  // that out, leaving a 300x150 default canvas with the pond in one corner.
  if (options.className) canvas.classList.add(options.className);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;

  let cellW = fontSize * 0.6;
  let scene: Scene = makeScene(1, 1);
  let cols = 0;
  let rows = 0;
  // [patch] Ambient water surface. Density comes from `ambient` (0 disables).
  let ambientField: AmbientField | null = null;
  const ambient = options.ambient ?? 0;
  let aspect = lineH / (fontSize * 0.6); // row height / typical cell width
  const charMask = options.charMask ?? null;

  function resize() {
    const box = canvas.getBoundingClientRect();
    const cap = typeof options.maxDpr === "function" ? options.maxDpr() : (options.maxDpr ?? 2);
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    canvas.width = Math.max(1, Math.round(box.width * dpr));
    canvas.height = Math.max(1, Math.round(box.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // [patch] In full-character mode the DOM publishes the exact cell metrics;
    // otherwise measure the canvas font as before.
    const grid = options.grid?.();
    if (grid) {
      cellW = grid.cw;
      lineH = grid.lh;
      ctx.font = `${fontSize}px ${grid.font}`;
    } else {
      ctx.font = font;
    }
    ctx.textBaseline = "middle";
    if (!grid) cellW = ctx.measureText("M").width || fontSize * 0.6;
    aspect = lineH / cellW;
    const c = Math.max(1, Math.floor(box.width / cellW));
    const r = Math.max(1, Math.floor(box.height / lineH));
    // a new grid resets the scene, so anything swimming re-enters from the edges
    if (c !== cols || r !== rows) {
      cols = c;
      rows = r;
      scene = makeScene(cols, rows);
      if (ambient > 0) ambientField = new AmbientField(cols, rows, reduced);
      if (reduced) for (let t = 0; t < STILL_MS; t += 33) scene.step(33);
    }
    draw();
  }

  function draw() {
    const bg = background();
    if (bg === "transparent") ctx.clearRect(0, 0, canvas.width, canvas.height);
    else {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    // [patch] The water's own colour, laid over the floor. On ink this is null —
    // the floor is already the pond. On paper it is the only thing standing
    // between a white koi and a blank sheet.
    if (WATER_VEIL) {
      ctx.fillStyle = WATER_VEIL;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const { W, field } = scene;
    const w = Math.min(cols, W);
    const h = Math.min(rows, scene.H);
    // [patch] Rebuild the text-avoidance mask only when the DOM changed. The
    // mask is in the same character grid as the water, so words carve a clean
    // channel through the surface instead of being covered by it.
    if (charMask) charMask.refresh(cols, rows, performance.now());
    const cm = charMask && charMask.cols === cols && charMask.rows === rows ? charMask : null;
    for (let y = 0; y < h; y += 1) {
      const py = (y + 0.5) * lineH;
      for (let x = 0; x < w; x += 1) {
        const cell = cm ? cm.mask[y * cols + x] : 0;
        if (cell === 1) continue; // under a word: leave the background clean
        let g = scene.cell?.(x, y) ?? null;
        // [patch] In full-character mode the fish are content too, so they are
        // muted a step: a body of solid '#' covers a lot of cells and would
        // otherwise out-shout the map and the panels sitting on top of it.
        const fromScene = !!g;
        if (!g) {
          let b = 0;
          let v = 0;
          if (ripples) {
            v = field[y * W + x];
            b = waterBucket(v < 0 ? -v : v);
          }
          if (b > 0) g = (v > 0 ? CREST : TROUGH)[b];
          // [patch] Calm water: a faint, drifting tone field so the surface reads
          // as water even between wakes (the source site's ambient characters).
          else if (ambientField) {
            // every band draws — band 0 is the muted `;` base, so calm water is
            // a dense field of ink-green/grey characters, not scattered dots.
            const a = ambientField.tone(x, y);
            // 3 = pane: a meter's empty half. Same glyphs, deeper ink, so the
            // bar holds water you can actually see instead of a blank slot.
            g = cell === 3 ? PANE[a] : AMBIENT[a];
          } else continue;
        }
        if (!g) continue;
        // A koi that touches the halo around a word is not drawn at all: at any
        // alpha a block of `#` next to a number reads as a strikethrough, and
        // the text is in front of the water anyway.
        if (cell === 2 && fromScene) continue;
        // A white body on a pale sheet has no edge of its own; the shadow is
        // that edge. It rides on the scene layer only and is cleared with the
        // glyph, so the text never picks it up.
        if (fromScene && SCENE_SHADOW) {
          ctx.shadowColor = SCENE_SHADOW;
          ctx.shadowBlur = 3;
        }
        if (cell === 2) {
          // Halo: dim the water around words, and tint it with the node row's
          // status so the data bleeds into the surface.
          const tone = cm!.tones[y * cols + x];
          ctx.globalAlpha = HALO_ALPHA;
          ctx.fillStyle = HALO_COLORS[tone] || g.color;
        } else if (fromScene && cm) {
          ctx.globalAlpha = SCENE_ALPHA;
          ctx.fillStyle = g.color;
        } else {
          ctx.globalAlpha = 1;
          ctx.fillStyle = g.color;
        }
        ctx.fillText(g.ch, x * cellW, py);
        if (SCENE_SHADOW) ctx.shadowBlur = 0;
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // [patch] pointer → ripples. The canvas carries `pointer-events:none` so it can
  // sit behind the page's content, so listening on it directly never fires.
  // Listen on the window instead (as the pond scene and the source site do), map
  // client coords into the canvas via getBoundingClientRect, and ignore pointers
  // over clickable elements so hovering a card doesn't splash behind it.
  let lastX = -1;
  let lastY = -1;
  let moveN = 0;
  const cellOf = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / cellW), y: Math.floor((e.clientY - r.top) / lineH), rect: r };
  };
  const ignored = (e: PointerEvent) => {
    if (!options.ignore) return false;
    const el = e.target;
    return el instanceof Element && !!el.closest(options.ignore);
  };
  const onMove = (e: PointerEvent) => {
    const c = cellOf(e);
    // outside the canvas box → no interaction at all
    if (c.x < 0 || c.y < 0 || c.x >= cols || c.y >= rows) {
      scene.mouse = null;
      return;
    }
    if (ignored(e)) {
      scene.mouse = null;
      return;
    }
    scene.mouse = c;
    if (c.x === lastX && c.y === lastY) return;
    lastX = c.x;
    lastY = c.y;
    if (moveN++ % 2 === 0) scene.splash(c.x, c.y, MOVE_AMP);
  };
  const onDown = (e: PointerEvent) => {
    if (ignored(e)) return;
    const c = cellOf(e);
    if (c.x < 0 || c.y < 0 || c.x >= cols || c.y >= rows) return;
    scene.splash(c.x, c.y, DOWN_AMP);
    // [patch] A click gives the koi a fresh point to swim to.
    scene.chaseTo?.(c.x, c.y);
  };
  const onLeave = () => {
    scene.mouse = null;
  };
  const interactive = !reduced && options.interactive !== false;
  if (interactive) {
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("blur", onLeave);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  // rAF already stops in hidden tabs; the observer also stops it while scrolled away.
  // [patch] Thin to fps when set, carrying the elapsed time into scene.step so the
  // koi keep their real-world speed and the wave clock stays on its 33ms ticks.
  let raf = 0;
  let last = 0;
  const minGap = options.fps && options.fps > 0 ? 1000 / options.fps : 0;
  let acc = 0;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = last ? now - last : 0;
    last = now;
    acc += dt;
    if (minGap && acc + 0.5 < minGap) return;
    const elapsed = acc;
    acc = 0;
    scene.step(elapsed);
    // [patch] Advance the ambient field on the same wall clock; it self-throttles
    // to a slow scan, so this is cheap even at 30fps.
    if (ambientField) ambientField.step(now, aspect);
    draw();
  }
  const io = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(raf);
    last = 0;
    acc = 0;
    if (entry.isIntersecting && !reduced) raf = requestAnimationFrame(frame);
  });
  io.observe(canvas);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      if (interactive) {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("blur", onLeave);
      }
      if (own) canvas.remove();
    },
  };
}
