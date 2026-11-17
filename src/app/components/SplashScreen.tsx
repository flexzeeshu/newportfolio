import { useEffect, useRef } from "react";
import { cubicBezier, motion, usePresence, useReducedMotion } from "motion/react";

interface SplashScreenProps {
  onFinish: () => void;
}

/* ════════════════════════════════════════════════════════════════════
 * "PORTFOLIO" — TITLE SEQUENCE
 *
 *  Act I   DROP       A dot falls into the empty frame and bounces to
 *                     rest. A bar drops onto it: "!".
 *  Act II  ASSEMBLE   The "!" turns over and becomes the word's own "i"
 *                     (the dot is its tittle, the bar its stem) while it
 *                     travels to its place. The other letters tumble in
 *                     around it one at a time, left → right, each landing
 *                     with a little overshoot.
 *  Act III RELEASE    Once the word is whole it holds, then on exit it
 *                     disintegrates left → right in a gust, over the hero
 *                     that is already growing.
 *
 *  The dot and the bar are not stand-ins: they are cut from the real "i"
 *  glyph, and every letter is drawn at the exact position it has in the
 *  set word, so the assembled letters and the bitmap the release dissolves
 *  are the same picture.
 *
 *  Everything is a pure function of time (no integration), so frame-rate
 *  never changes the choreography. Warm white on black only — the one soft
 *  halo is the light the dot lands in, and it is gone before the word is.
 * ════════════════════════════════════════════════════════════════════ */

const WORD = "Portfolio";
const INK = "255,255,249"; // #fffff9 — same ink as the rest of the site
const FONT = "Satoshi, sans-serif";

// Timeline (seconds)
const DOT_IN = [0.1, 0.85]; // the dot falls and bounces to rest
const STEM_IN = [0.72, 1.3]; // the bar drops onto it
const TURN = [1.4, 2.55]; // "!" turns over into "i" and travels to its slot
const LETTERS_START = 1.42; // first letter starts tumbling in
const LETTER_LAG = 0.11; // …each next one this much later
const LETTER_SPAN = 0.78; // one letter, from first sight to rest
const HOLD_END = 3.45; // the word is whole (last letter lands at ~2.97) and has held: hero starts here (onFinish)
const FEATHER = 0.14; // soft edge of the release wipe (fraction of word width)
const RELEASE_SPAN = 0.55; // wipe speed of the disintegration
const RELEASE_TOTAL = 1.4; // safe to unmount after this

/* ── Easing ── */
const LUT_N = 256;
const bake = (f: (t: number) => number) => {
  const a = new Float32Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) a[i] = f(i / LUT_N);
  return a;
};
const EASE_OUT = bake(cubicBezier(0.23, 1, 0.32, 1)); // strong ease-out
const sample = (lut: Float32Array, p: number) => {
  const x = p * LUT_N;
  const i = x | 0;
  return i >= LUT_N ? lut[LUT_N] : lut[i] + (lut[i + 1] - lut[i]) * (x - i);
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, r: number[]) => clamp01((t - r[0]) / (r[1] - r[0]));

/** A dropped thing coming to rest: falls, then three smaller and smaller bounces. */
function bounceOut(p: number) {
  const n = 7.5625;
  const d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
/** Arrives a little past its mark and settles back (c = how far past). */
const backOut = (p: number, c = 1.5) => 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// Small deterministic PRNG so the pattern is identical every load / resize
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Layout: one number decides everything ── */
function fontSizeFor(vw: number) {
  const pad = vw >= 640 ? 120 : 48;
  return Math.min((vw - pad) / 5.9, 300);
}

/** One letter of the word, as its own bitmap. All numbers are CSS px. */
type Letter = {
  bmp: HTMLCanvasElement;
  /** where the bitmap sits in the word's box, and its width (its height is the box height) */
  x: number;
  w: number;
  /** centre of the glyph's ink inside the bitmap: what it turns and scales about */
  cx: number;
  cy: number;
  /** where it tumbles in from, relative to its place, and how far it is turned at first */
  ox: number;
  oy: number;
  rot: number;
  /** when it starts (the "i" has its own act) */
  at: number;
};

/** A piece of the "i" (its tittle or its stem): a rectangle of the "i" bitmap. CSS px. */
type Part = { x: number; y: number; w: number; h: number };

type Scene = {
  W: number;
  H: number;
  dpr: number;
  fontPx: number;
  // crisp text bitmap + its placement
  text: HTMLCanvasElement;
  tmp: HTMLCanvasElement;
  left: number;
  top: number;
  bw: number;
  bh: number;
  // the word, letter by letter
  letters: Letter[];
  iAt: number; // index of the "i", -1 if the word has none
  dot: Part | null;
  stem: Part | null;
  // particles (release only): each rests on the lettering until the gust takes it
  n: number;
  tx: Float32Array;
  ty: Float32Array;
  sd: Float32Array; // seed 0..1
  rx: Float32Array; // random for release
  ry: Float32Array;
  dd: Float32Array; // release delay
  ddu: Float32Array; // release duration
  sz: Float32Array;
};

function buildScene(W: number, H: number, dpr: number): Scene {
  const fontPx = fontSizeFor(W);
  const font = `900 ${fontPx}px ${FONT}`;
  const spacing = -0.03 * fontPx;
  const pad = Math.ceil(fontPx * 0.12);

  const setup = (c: CanvasRenderingContext2D) => {
    c.font = font;
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    // Native letter-spacing keeps real pair kerning (Chrome/Edge/Firefox/Safari 17+)
    if ("letterSpacing" in c) (c as any).letterSpacing = `${spacing}px`;
  };

  // measure
  const m = document.createElement("canvas").getContext("2d")!;
  setup(m);
  const mt = m.measureText(WORD);
  const ascent = Math.ceil(mt.actualBoundingBoxAscent);
  const descent = Math.ceil(mt.actualBoundingBoxDescent);
  const bw = Math.ceil(mt.width) + pad * 2;
  const bh = ascent + descent + pad * 2;

  // crisp bitmap at device resolution
  const text = document.createElement("canvas");
  text.width = Math.ceil(bw * dpr);
  text.height = Math.ceil(bh * dpr);
  const tc = text.getContext("2d")!;
  tc.scale(dpr, dpr);
  setup(tc);
  tc.fillStyle = `rgb(${INK})`;
  tc.fillText(WORD, pad, pad + ascent);

  const tmp = document.createElement("canvas");
  tmp.width = text.width;
  tmp.height = text.height;

  const left = Math.round((W - bw) / 2);
  const top = Math.round((H - (ascent + descent)) / 2 - pad);

  const rnd = mulberry32(0xc0ffee);

  /* ── the word, letter by letter ──
   * A letter's origin in the set word is the width of the text up to and including it, minus
   * its own advance: that keeps the kerning with the letter before it. Drawn there on its own,
   * it lands on exactly the pixels it has in the full bitmap. */
  const chars = [...WORD];
  const iAt = chars.indexOf("i");
  let order = 0;
  const letters: Letter[] = chars.map((ch, k) => {
    const adv = m.measureText(ch).width;
    const x = m.measureText(chars.slice(0, k + 1).join("")).width - adv;
    const w = Math.ceil(adv) + pad * 2;
    const bmp = document.createElement("canvas");
    bmp.width = Math.ceil(w * dpr);
    bmp.height = text.height;
    const lc = bmp.getContext("2d")!;
    lc.scale(dpr, dpr);
    setup(lc);
    lc.fillStyle = `rgb(${INK})`;
    lc.fillText(ch, pad, pad + ascent);

    const g = m.measureText(ch);
    const cx = pad + (g.actualBoundingBoxRight - g.actualBoundingBoxLeft) / 2;
    const cy = pad + ascent + (g.actualBoundingBoxDescent - g.actualBoundingBoxAscent) / 2;
    // alternately from below and from above, never straight: each has its own lean and spin
    const side = k % 2 ? -1 : 1;
    const at = k === iAt ? TURN[0] : LETTERS_START + order++ * LETTER_LAG;
    return {
      bmp, x, w, cx, cy,
      ox: (rnd() - 0.5) * fontPx * 0.9,
      oy: side * fontPx * (0.95 + rnd() * 0.5),
      rot: -side * (2.1 + rnd() * 1.7),
      at,
    };
  });

  /* ── the "i" in two pieces ── find the empty rows between its tittle and its stem */
  let dot: Part | null = null;
  let stem: Part | null = null;
  if (iAt >= 0) {
    const L = letters[iAt];
    const pw = L.w;
    const probeI = document.createElement("canvas");
    probeI.width = pw;
    probeI.height = bh;
    const ic = probeI.getContext("2d", { willReadFrequently: true })!;
    setup(ic);
    ic.fillStyle = "#fff";
    ic.fillText("i", pad, pad + ascent);
    const px = ic.getImageData(0, 0, pw, bh).data;
    const inkRow = (y: number) => {
      for (let x = 0; x < pw; x++) if (px[(y * pw + x) * 4 + 3] > 60) return true;
      return false;
    };
    const cols = (y0: number, y1: number) => {
      let lo = pw;
      let hi = -1;
      for (let y = y0; y < y1; y++)
        for (let x = 0; x < pw; x++)
          if (px[(y * pw + x) * 4 + 3] > 60) {
            if (x < lo) lo = x;
            if (x > hi) hi = x;
          }
      return [lo, hi + 1];
    };
    let y = 0;
    while (y < bh && !inkRow(y)) y++;
    const d0 = y;
    while (y < bh && inkRow(y)) y++;
    const d1 = y;
    while (y < bh && !inkRow(y)) y++;
    const s0 = y;
    while (y < bh && inkRow(y)) y++;
    const s1 = y;
    // a typeface whose "i" is one piece just tumbles in whole, like the rest
    if (d1 > d0 && s1 > s0 && s0 > d1) {
      const [dl, dr] = cols(d0, d1);
      const [sl, sr] = cols(s0, s1);
      // a pixel of margin so the antialiased edge is inside the cut
      dot = { x: dl - 1, y: d0 - 1, w: dr - dl + 2, h: d1 - d0 + 2 };
      stem = { x: sl - 1, y: s0 - 1, w: sr - sl + 2, h: s1 - s0 + 2 };
      // the "!" turns about the middle of the whole glyph, so it lands exactly on itself
      L.cx = (Math.min(dl, sl) + Math.max(dr, sr)) / 2;
      L.cy = (d0 + s1) / 2;
    }
  }

  // sample the glyphs at 1x to get particle targets
  const probe = document.createElement("canvas");
  probe.width = bw;
  probe.height = bh;
  const pc = probe.getContext("2d", { willReadFrequently: true })!;
  setup(pc);
  pc.fillStyle = "#fff";
  pc.fillText(WORD, pad, pad + ascent);
  const data = pc.getImageData(0, 0, bw, bh).data;
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < bw && y < bh && data[(y * bw + x) * 4 + 3] > 140;

  const step = Math.max(2, Math.round(fontPx / 90));
  const erode = Math.max(1, Math.round(step / 2));

  const tx: number[] = [];
  const ty: number[] = [];
  for (let y = 0; y < bh; y += step) {
    for (let x = 0; x < bw; x += step) {
      // jitter inside the cell so the dust never reads as a grid
      const px = Math.min(bw - 1, Math.floor(x + rnd() * step));
      const py = Math.min(bh - 1, Math.floor(y + rnd() * step));
      // keep only interior points → no fuzz outside the crisp edge
      if (
        solid(px, py) &&
        solid(px - erode, py) &&
        solid(px + erode, py) &&
        solid(px, py - erode) &&
        solid(px, py + erode)
      ) {
        tx.push(left + px);
        ty.push(top + py);
      }
    }
  }

  const n = tx.length;
  const A = () => new Float32Array(n);
  const s: Scene = {
    W, H, dpr, fontPx, text, tmp, left, top, bw, bh, letters, iAt, dot, stem, n,
    tx: A(), ty: A(), sd: A(), rx: A(), ry: A(), dd: A(), ddu: A(), sz: A(),
  };

  const base = Math.max(0.75, Math.min(1.5, fontPx / 190));
  const classes = [0.9, 1.2, 1.6, 2.2];
  const cum = [0.42, 0.72, 0.92, 1];

  for (let i = 0; i < n; i++) {
    s.sd[i] = rnd();
    s.rx[i] = rnd();
    s.ry[i] = rnd();
    s.tx[i] = tx[i];
    s.ty[i] = ty[i];
    const nx = clamp01((tx[i] - left - pad) / (bw - pad * 2));

    // RELEASE: gust sweeps left → right
    s.dd[i] = nx * RELEASE_SPAN + rnd() * 0.12;
    s.ddu[i] = 0.65 + rnd() * 0.5;

    const r = rnd();
    let k = 0;
    while (r > cum[k]) k++;
    s.sz[i] = classes[k] * base;
  }

  return s;
}

/* Draw the crisp bitmap with everything left of the front wiped away through a
 * feathered alpha ramp (the release). */
function drawCrisp(ctx: CanvasRenderingContext2D, s: Scene, front: number) {
  if (front >= 1 + FEATHER) return;
  if (front <= -FEATHER) {
    ctx.drawImage(s.text, s.left, s.top, s.bw, s.bh);
    return;
  }
  const t = s.tmp.getContext("2d")!;
  t.globalCompositeOperation = "copy";
  t.drawImage(s.text, 0, 0);
  t.globalCompositeOperation = "destination-in";
  const g = t.createLinearGradient(0, 0, s.tmp.width, 0);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(clamp01(front), "rgba(0,0,0,0)");
  g.addColorStop(clamp01(front + FEATHER), "rgba(0,0,0,1)");
  g.addColorStop(1, "rgba(0,0,0,1)");
  t.fillStyle = g;
  t.fillRect(0, 0, s.tmp.width, s.tmp.height);
  t.globalCompositeOperation = "source-over";
  ctx.drawImage(s.tmp, s.left, s.top, s.bw, s.bh);
}

/** A whole letter, turned and scaled about the middle of its ink, with that middle at (x, y). */
function drawLetter(ctx: CanvasRenderingContext2D, s: Scene, L: Letter, x: number, y: number, rot: number, scale: number, alpha: number) {
  if (alpha < 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.drawImage(L.bmp, -L.cx, -L.cy, L.w, s.bh);
  ctx.restore();
}

/** One piece of the "i", upside down (as it sits in the "!"), with its middle at (x, y). */
function drawPart(ctx: CanvasRenderingContext2D, s: Scene, L: Letter, p: Part, x: number, y: number) {
  const k = s.dpr;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI);
  ctx.drawImage(L.bmp, p.x * k, p.y * k, p.w * k, p.h * k, -p.w / 2, -p.h / 2, p.w, p.h);
  ctx.restore();
}

/** Acts I and II: the dot, the bar, and the letters arriving. */
function drawAssembly(ctx: CanvasRenderingContext2D, s: Scene, t: number) {
  const { W, H, letters, iAt, dot, stem } = s;
  const cx0 = W / 2; // the "!" stands in the middle of the frame
  const cy0 = H / 2;

  for (let k = 0; k < letters.length; k++) {
    const L = letters[k];
    const hx = s.left + L.x + L.cx; // where the middle of its ink belongs
    const hy = s.top + L.cy;

    if (k === iAt && dot && stem) {
      const turn = span(t, TURN);
      if (turn <= 0) {
        // the light the dot lands in
        const lit = span(t, [DOT_IN[0] + 0.25, DOT_IN[1]]);
        if (lit > 0) {
          const r = s.fontPx * 0.95;
          const g = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, r);
          g.addColorStop(0, `rgba(${INK},${0.1 * lit})`);
          g.addColorStop(1, `rgba(${INK},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(cx0 - r, cy0 - r, r * 2, r * 2);
        }
        // in the "!" every point of the glyph sits mirrored through its middle
        const rest = (p: Part) => [cx0 - (p.x + p.w / 2 - L.cx), cy0 - (p.y + p.h / 2 - L.cy)];
        const fall = H / 2 + s.fontPx; // from above the frame
        if (t >= DOT_IN[0]) {
          const [x, y] = rest(dot);
          drawPart(ctx, s, L, dot, x, y - fall * (1 - bounceOut(span(t, DOT_IN))));
        }
        if (t >= STEM_IN[0]) {
          const [x, y] = rest(stem);
          drawPart(ctx, s, L, stem, x, y - fall * (1 - bounceOut(span(t, STEM_IN))));
        }
      } else {
        // the "!" turns over into the "i", hopping across to its slot in the word
        const halo = 1 - span(turn, [0, 0.55]);
        if (halo > 0) {
          const r = s.fontPx * 0.95;
          const g = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, r);
          g.addColorStop(0, `rgba(${INK},${0.1 * halo})`);
          g.addColorStop(1, `rgba(${INK},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(cx0 - r, cy0 - r, r * 2, r * 2);
        }
        const go = inOut(turn);
        const x = cx0 + (hx - cx0) * go;
        const y = cy0 + (hy - cy0) * go - Math.sin(Math.PI * turn) * s.fontPx * 0.32;
        drawLetter(ctx, s, L, x, y, Math.PI * (1 - backOut(turn, 1.2)), 1, 1);
      }
      continue;
    }

    if (t < L.at) continue;
    const p = clamp01((t - L.at) / LETTER_SPAN);
    if (p >= 1) {
      drawLetter(ctx, s, L, hx, hy, 0, 1, 1);
      continue;
    }
    const e = backOut(p, 1.35); // lands a touch past its place, then settles
    drawLetter(
      ctx, s, L,
      hx + L.ox * (1 - e),
      hy + L.oy * (1 - e),
      L.rot * (1 - e),
      0.35 + 0.65 * sample(EASE_OUT, p),
      Math.min(1, p * 4.5)
    );
  }
}

function render(
  ctx: CanvasRenderingContext2D,
  s: Scene,
  t: number, // seconds since start
  te: number, // seconds since release began (-1 = not yet)
  reduce: boolean
) {
  const { W, H, dpr } = s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Slow camera pull-back: the whole title settles from 105% → 100%
  const cam = 1 + 0.05 * (1 - sample(EASE_OUT, clamp01(t / 3.4)));
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam, cam);
  ctx.translate(-W / 2, -H / 2);

  if (reduce) {
    // Gentler variant: nothing travels, just a fade
    const a = te >= 0 ? 1 - clamp01(te / 0.4) : clamp01((t - 0.1) / 0.5);
    ctx.globalAlpha = a;
    ctx.drawImage(s.text, s.left, s.top, s.bw, s.bh);
    ctx.globalAlpha = 1;
    return;
  }

  if (te < 0) {
    drawAssembly(ctx, s, t);
    return;
  }

  // RELEASE: the dust was resting on the lettering all along; the gust takes it left → right
  const gust = Math.max(0.55, W / 1440);
  ctx.fillStyle = `rgb(${INK})`;
  for (let i = 0; i < s.n; i++) {
    const size = s.sz[i];
    const q = clamp01((te - s.dd[i]) / s.ddu[i]);
    let x = s.tx[i];
    let y = s.ty[i];
    let a = 1;
    let streak = 0;
    if (q > 0) {
      const ei = Math.pow(q, 2.2); // gust accelerates
      const dx = (140 + s.rx[i] * 560) * gust * ei;
      const dy = ((s.ry[i] - 0.5) * 170 + Math.sin(s.sd[i] * 29 + q * 5) * 36) * gust * ei;
      x += dx;
      y += dy;
      streak = dx * 0.1; // velocity streak: free motion blur
      a = 1 - Math.pow(q, 1.6);
    }
    if (a < 0.02) continue;
    ctx.globalAlpha = a;
    ctx.fillRect(x - streak, y, streak + size, size);
  }
  ctx.globalAlpha = 1;

  // Crisp lettering sits on top of the dust until the wipe passes
  drawCrisp(ctx, s, -FEATHER + (te / RELEASE_SPAN) * (1 + FEATHER));
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const reduce = useReducedMotion() ?? false;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPresent, safeToRemove] = usePresence();

  // Latest values for the long-lived animation loop
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const safeRef = useRef(safeToRemove);
  safeRef.current = safeToRemove;
  const releaseAt = useRef<number | null>(null);

  // The parent unmounting us (isPresent → false) is the cue to release
  useEffect(() => {
    if (!isPresent && releaseAt.current === null) releaseAt.current = performance.now();
  }, [isPresent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let scene: Scene | null = null;
    let raf = 0;
    let cancelled = false;
    let finished = false;
    let removed = false;
    let start = 0;

    const layout = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = window.innerWidth;
      const H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      scene = buildScene(W, H, dpr);
    };

    const frame = (now: number) => {
      if (cancelled || !scene) return;
      const t = (now - start) / 1000;
      const te = releaseAt.current === null ? -1 : (now - releaseAt.current) / 1000;
      render(ctx, scene, t, te, reduce);

      if (!finished && t >= (reduce ? 1.4 : HOLD_END)) {
        finished = true;
        onFinishRef.current();
      }
      if (te >= (reduce ? 0.45 : RELEASE_TOTAL)) {
        if (!removed) {
          removed = true;
          safeRef.current?.();
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const go = () => {
      if (cancelled || scene) return;
      layout();
      start = performance.now();
      raf = requestAnimationFrame(frame);
    };

    // Wait for Satoshi so the letters are cut from the real typeface
    const failSafe = setTimeout(go, 1200);
    if (document.fonts?.load) {
      document.fonts.load("900 64px Satoshi").then(go, go);
    } else {
      go();
    }

    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => scene && layout(), 120);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(failSafe);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, [reduce]);

  return (
    <div
      role="status"
      aria-label="Loading portfolio"
      className="fixed inset-0 z-[9999] overflow-hidden select-none"
      style={{ pointerEvents: isPresent ? "auto" : "none" }}
    >
      {/* Black field fades out under the dispersing dust, revealing the hero */}
      <motion.div
        className="absolute inset-0 bg-[#030301]"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.9, delay: 0.25, ease: "easeOut" } }}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full" />
    </div>
  );
}
