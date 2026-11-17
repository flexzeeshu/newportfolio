import { useEffect, useState } from "react";

/*
 * Setting a word as separate letter boxes (so each letter can move on its own)
 * drops the font's kerning: at display sizes "Vo" opens up by 20px. The pairs
 * are measured once and handed back as margins, so the split word sets exactly
 * like the unsplit one.
 *
 *   kern[j]  em to add before letter j (0 for the first)
 *   width    set width of the whole text in em, including `track` per letter
 */
export type Glyphs = { kern: number[]; width: number };

const cache = new Map<string, Glyphs>();

/** Satoshi Black metrics for `text`. `track` is the letter-spacing it will be set with, in em. */
export function useGlyphs(text: string, track = 0) {
  const key = `${track}|${text}`;
  const [g, setG] = useState<Glyphs>(() => cache.get(key) ?? { kern: [], width: text.length * 0.56 });
  useEffect(() => {
    const hit = cache.get(key);
    if (hit) return setG(hit);
    let live = true;
    const font = "900 100px Satoshi";
    document.fonts
      .load(font)
      .then((faces) => {
        if (!faces.length) return; // Satoshi unavailable: keep the estimate, measure nothing
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) return;
        ctx.font = font;
        const w = (t: string) => ctx.measureText(t).width / 100;
        const chars = [...text];
        const out = {
          kern: chars.map((c, j) => (j ? w(chars[j - 1] + c) - w(chars[j - 1]) - w(c) : 0)),
          width: w(text) + track * chars.length,
        };
        cache.set(key, out);
        if (live) setG(out);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, text, track]);
  return g;
}
