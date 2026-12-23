import React, { createContext, useContext, useEffect, useState } from "react";
import {
  AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from "remotion";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadBarlow } from "@remotion/google-fonts/Barlow";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const anton = loadAnton("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const barlow = loadBarlow("normal", { weights: ["600", "800"], subsets: ["latin", "latin-ext"] });
const nastaliq = loadNastaliq("normal", { weights: ["700"] });
const ANTON = anton.fontFamily, BARLOW = barlow.fontFamily, URDU = nastaliq.fontFamily;

export const FPS = 30;
// One look for every scene: satellite ground, white and gold headline, cream and gold cards.
const NAVY = "#0b1b38";
const GOLD = "#ffc04a";
const CREAM = "#fbf4e4";
const WHITE = "#ffffff";
const RED = "#c62828";
// The grid. Everything touches the same left and right edges and the cards always end on BOTTOM,
// which is above Instagram's own buttons and caption.
const L = 64, W = 952, TOP = 196, BOTTOM = 1590, GAP = 20;

type Word = { w: string; s: number; e: number };
type Visual = Record<string, any> & { type: string };
export type Scene = { say: string; highlight: string[]; source: string; visual: Visual; frames: number; vo?: string; words?: Word[] };
export type Outlet = { name: string; leaning: string; delayLabel: string | null };
export type ExplainerProps = {
  scenes: Scene[]; dateLabel: string; outlets: Outlet[]; totalOutlets: number;
  photo: string | null; music: string | null; mapsFile: string | null;
  images?: string[];
  handle?: string;
  background?: string | null;
};

export const totalFrames = (p: ExplainerProps) => p.scenes.reduce((n, s) => n + s.frames, 0);

const LEANING: Record<string, string> = {
  government: "Pro-government", opposition: "Pro-opposition", establishment: "Pro-establishment",
  "anti-establishment": "Critical of establishment", independent: "Independent", partisan: "Partisan", unknown: "Not rated",
};

const Bg = createContext<string | null>(null);
const pop = (frame: number, fps: number, delay = 0, damping = 18) =>
  spring({ frame: frame - delay, fps, config: { damping, stiffness: 160, mass: 0.7 } });
// Visible from the first frame: an empty screen at a scene change makes people swipe away.
const rise = (frame: number, fps: number, delay = 0): React.CSSProperties => {
  const s = pop(frame, fps, delay);
  return { opacity: 0.35 + 0.65 * Math.min(1, s), transform: `translateY(${(1 - s) * 36}px)` };
};
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// ── text fitting ──
let ctx: CanvasRenderingContext2D | null = null;
const measure = (text: string, font: string) => {
  ctx ??= document.createElement("canvas").getContext("2d")!;
  ctx.font = font;
  return ctx.measureText(text);
};
const antonWidth = (t: string) => measure(t, `400 100px ${ANTON}`).width / 100;
const capHeight = () => measure("H", `400 100px ${ANTON}`).actualBoundingBoxAscent / 100;

type Line = { words: number[]; size: number; y: number };
// Headline block: every line is stretched to the full width, using the line count that fills the box best.
function fitBlock(words: string[], width: number, height: number, maxSize: number): { lines: Line[]; height: number } {
  const cap = capHeight(), gap = 26, space = antonWidth("n n") - antonWidth("nn");
  const w = words.map((x) => antonWidth(x));
  let best: { lines: Line[]; height: number } | null = null;
  for (let n = 1; n <= Math.min(7, words.length); n++) {
    // Split into n lines with the most even widths.
    const memo = new Map<string, { cost: number; cuts: number[] }>();
    const wide = (a: number, b: number) => w.slice(a, b).reduce((s, x) => s + x, 0) + space * (b - a - 1);
    const target = wide(0, words.length) / n;
    const go = (i: number, left: number): { cost: number; cuts: number[] } => {
      const k = `${i}|${left}`;
      if (memo.has(k)) return memo.get(k)!;
      let r = { cost: Infinity, cuts: [] as number[] };
      if (left === 1) r = { cost: (wide(i, words.length) - target) ** 2, cuts: [words.length] };
      else for (let j = i + 1; j <= words.length - left + 1; j++) {
        const rest = go(j, left - 1), cost = (wide(i, j) - target) ** 2 + rest.cost;
        if (cost < r.cost) r = { cost, cuts: [j, ...rest.cuts] };
      }
      memo.set(k, r);
      return r;
    };
    let a = 0, y = 0;
    const lines: Line[] = [];
    for (const b of go(0, n).cuts) {
      const size = Math.min(maxSize, width / wide(a, b));
      y += size * cap;
      lines.push({ words: Array.from({ length: b - a }, (_, k) => a + k), size, y });
      y += gap;
      a = b;
    }
    const total = y - gap;
    if (total <= height && (!best || total > best.height)) best = { lines, height: total };
  }
  if (best) return best;
  // Very short text: one line, limited by the height.
  const size = Math.min(maxSize, height / cap, width / antonWidth(words.join(" ")));
  return { lines: [{ words: words.map((_, i) => i), size, y: size * cap }], height: size * cap };
}

// Largest size at which wrapped text fits its box.
function fitWrap(text: string, width: number, height: number, max: number, min: number, weight = 800, lh = 1.16): number {
  const words = String(text).split(/\s+/);
  for (let size = max; size > min; size -= 2) {
    let lines = 1, x = 0, ok = true;
    const sp = measure(" ", `${weight} ${size}px ${BARLOW}`).width;
    for (const word of words) {
      const ww = measure(word, `${weight} ${size}px ${BARLOW}`).width;
      if (ww > width) { ok = false; break; }
      if (x && x + sp + ww > width) { lines++; x = ww; } else x += (x ? sp : 0) + ww;
    }
    if (ok && lines * size * lh <= height) return size;
  }
  return min;
}

const isStamp = (scene: Scene) => !["map", "stat", "quote", "claim", "list", "headlines", "outlets", "end"].includes(scene.visual.type);
const wordsOf = (scene: Scene): Word[] => scene.words?.length ? scene.words : scene.say.split(" ").map((w, i) => ({ w, s: i * 0.25, e: i * 0.25 + 0.22 }));
const layout = (scene: Scene, height: number, max = 420) => fitBlock(wordsOf(scene).map((w) => w.w.toUpperCase()), W, height, max);
const stampSub = (scene: Scene) => String(scene.visual.sub ?? "").trim();
// A stamp scene is the sentence itself, filling the whole screen.
const captionHeight = (scene: Scene) => (scene.visual.type === "end" ? 760 : isStamp(scene) ? BOTTOM - TOP - (stampSub(scene) ? 200 : 0) : 430);

// ── shared pieces ──
const Ground: React.FC<{ total: number }> = ({ total }) => {
  const frame = useCurrentFrame();
  const bg = useContext(Bg);
  const k = frame / Math.max(1, total);
  return (
    <AbsoluteFill style={{ background: NAVY }}>
      {bg && <Img src={staticFile(bg)} style={{ width: 1080, height: 1920, transform: `scale(${1.5 + 0.35 * k}) translate(${60 - 120 * k}px, ${-40 + 60 * k}px)`, filter: "saturate(1.7) brightness(1.35)" }} />}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(13,42,98,0.82) 0%, rgba(13,42,98,0.6) 45%, rgba(13,42,98,0.34) 100%)" }} />
    </AbsoluteFill>
  );
};

const Caption: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const words = wordsOf(scene);
  const hl = new Set((scene.highlight || []).flatMap((h) => h.split(/\s+/).map(clean)).filter(Boolean));
  const block = layout(scene, captionHeight(scene));
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      {block.lines.map((line, n) => (
        <text key={n} x={L} y={TOP + line.y} fontFamily={ANTON} fontSize={line.size} style={{ filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.45))" }}>
          {line.words.map((i, k) => {
            const on = interpolate(t, [words[i].s - 0.05, words[i].s + 0.07], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            // The whole line is readable at once (most people watch muted); spoken words light up.
            return <tspan key={i} fill={words[i].w.split(/\s+/).some((x) => hl.has(clean(x))) ? GOLD : WHITE} fillOpacity={0.45 + 0.55 * on}>{(k ? " " : "") + words[i].w.toUpperCase()}</tspan>;
          })}
        </text>
      ))}
    </svg>
  );
};

const Header: React.FC<{ index: number; count: number; dateLabel: string }> = ({ index, count, dateLabel }) => (
  <div style={{ position: "absolute", top: 84, left: L, width: W, height: 72, display: "flex", alignItems: "center", gap: 18, fontFamily: BARLOW, fontWeight: 800, fontSize: 30, letterSpacing: 2, color: WHITE }}>
    <span style={{ width: 64, height: 64, borderRadius: 14, background: GOLD, color: NAVY, fontFamily: URDU, fontSize: 30, lineHeight: "58px", textAlign: "center", flexShrink: 0 }}>سچ</span>
    <span>SACHHH</span>
    <span style={{ flex: 1, display: "flex", gap: 8 }}>
      {Array.from({ length: count }, (_, i) => <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i <= index ? GOLD : "rgba(255,255,255,0.3)" }} />)}
    </span>
    <span>{dateLabel.toUpperCase()}</span>
  </div>
);

const SourceLine: React.FC<{ text: string }> = ({ text }) => text ? (
  <div style={{ position: "absolute", top: BOTTOM + 22, left: L, width: W, fontFamily: BARLOW, fontWeight: 800, fontSize: 26, letterSpacing: 1.5, color: WHITE, textShadow: "0 2px 10px rgba(0,0,0,0.8)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
    <span style={{ color: GOLD }}>SOURCE</span>{"  "}{text}
  </div>
) : null;

// The card area under the headline, always full width and always down to BOTTOM.
const Panel: React.FC<{ scene: Scene; children: (h: number) => React.ReactNode }> = ({ scene, children }) => {
  const top = Math.round(TOP + layout(scene, captionHeight(scene)).height + 52);
  return <div style={{ position: "absolute", left: L, top, width: W, height: BOTTOM - top, display: "flex", flexDirection: "column", gap: GAP }}>{children(BOTTOM - top)}</div>;
};
const card = (bg: string): React.CSSProperties => ({ background: bg, borderRadius: 28, boxShadow: "0 24px 60px rgba(0,0,0,0.35)", boxSizing: "border-box", overflow: "hidden" });
const band: React.CSSProperties = { fontFamily: BARLOW, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", boxSizing: "border-box", padding: "0 40px" };

// Anton text that fills a box in both directions.
const Big: React.FC<{ text: string; width: number; height: number; color: string; max?: number }> = ({ text, width, height, color, max = 520 }) => {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const b = fitBlock(words, width, height, max);
  return (
    <svg width={width} height={height} style={{ overflow: "visible", display: "block" }}>
      {b.lines.map((l, i) => <text key={i} x={width / 2} y={(height - b.height) / 2 + l.y} textAnchor="middle" fontFamily={ANTON} fontSize={l.size} fill={color}>{l.words.map((k) => words[k]).join(" ")}</text>)}
    </svg>
  );
};

// ── scenes ──
const MapVisual: React.FC<{ v: Visual; shapes: { d: string; hi: boolean }[] | null; textEnd: number }> = ({ v, shapes, textEnd }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const zoom = interpolate(frame, [0, 54], [1.45, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) + frame * 0.0004;
  const [px, py] = v.pin;
  const ring1 = (frame % 36) / 36, ring2 = ((frame + 18) % 36) / 36;
  const tagIn = pop(frame, fps, 10);
  const draw = v.to ? interpolate(frame, [16, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  const tagW = 60 + String(v.label || "").length * 25;
  const underTag = (l: any) => Math.abs(l.y - py) < 70 && (px > 640 ? l.x > px - tagW - 110 && l.x < px : l.x < px + tagW + 110 && l.x > px);
  const curve = v.to ? (() => {
    const [tx, ty] = v.to;
    return `M${px},${py} Q${(px + tx) / 2},${Math.min(py, ty) - Math.hypot(tx - px, ty - py) * 0.35} ${tx},${ty}`;
  })() : null;
  const tag = (bg: string): React.CSSProperties => ({ fontFamily: BARLOW, fontWeight: 800, fontSize: 40, letterSpacing: 1, padding: "8px 24px", borderRadius: 12, background: bg, color: NAVY, whiteSpace: "nowrap", boxShadow: "0 10px 26px rgba(0,0,0,0.5)" });
  return (
    <AbsoluteFill style={{ background: NAVY }}>
      {v.sat && <Img src={staticFile(v.sat)} style={{ position: "absolute", width: 1080, height: 1920, filter: "saturate(1.2) brightness(1.12)", transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }} />}
      <svg width={1080} height={1920} style={{ position: "absolute", transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }}>
        {(shapes || []).map((s, i) => (
          <path key={i} d={s.d} fill={s.hi ? "rgba(255,192,74,0.12)" : "rgba(11,27,56,0.38)"} stroke={s.hi ? GOLD : "rgba(255,255,255,0.4)"} strokeWidth={s.hi ? 5 : 1.5} />
        ))}
        {v.labels?.filter((l: any) => l.y > textEnd + 90 && !underTag(l) && Math.hypot(l.x - px, l.y - py) > 170 && (!v.to || Math.hypot(l.x - v.to[0], l.y - v.to[1]) > 150)).map((l: any, i: number) => (
          <text key={i} x={l.x} y={l.y} textAnchor="middle" fontFamily={BARLOW} fontWeight={800} fontSize={28} letterSpacing={6} fill={WHITE} stroke="rgba(0,0,0,0.7)" strokeWidth={6} paintOrder="stroke">{l.name}</text>
        ))}
        {curve && <path d={curve} fill="none" stroke={GOLD} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />}
        {v.to && draw > 0.95 && <circle cx={v.to[0]} cy={v.to[1]} r={16} fill={WHITE} stroke={GOLD} strokeWidth={6} />}
        <circle cx={px} cy={py} r={20 + ring1 * 110} fill="none" stroke={GOLD} strokeWidth={5} opacity={(1 - ring1) * 0.9} />
        <circle cx={px} cy={py} r={20 + ring2 * 110} fill="none" stroke={WHITE} strokeWidth={3} opacity={(1 - ring2) * 0.7} />
        <circle cx={px} cy={py} r={18} fill={GOLD} stroke={WHITE} strokeWidth={6} />
      </svg>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(11,27,56,0.96) 0px, rgba(11,27,56,0.86) ${textEnd}px, rgba(11,27,56,0) ${textEnd + 210}px, rgba(11,27,56,0) 1500px, rgba(11,27,56,0.7) 1920px)` }} />
      <div style={{ position: "absolute", left: px > 640 ? undefined : px + 40, right: px > 640 ? 1080 - px + 40 : undefined, top: py - 34, opacity: Math.min(1, tagIn), transform: `scale(${0.82 + tagIn * 0.18})`, transformOrigin: px > 640 ? "right center" : "left center", ...tag(GOLD) }}>{v.label}</div>
      {v.to && draw > 0.95 && v.toPlace && <div style={{ position: "absolute", left: Math.min(Math.max(v.to[0] - 100, L), 760), top: v.to[1] + 36, ...tag(WHITE) }}>{v.toPlace}</div>}
    </AbsoluteFill>
  );
};

const StatVisual: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = scene.visual;
  const raw = String(v.value), num = Number(raw.replace(/,/g, ""));
  const k = interpolate(frame, [2, 24], [0.4, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const wrap = (x: string) => { const a = String(v.approx || ""); return /more than|over|at least/.test(a) ? `${x}+` : /nearly|about|around/.test(a) ? `~${x}` : a === "up to" ? `≤${x}` : x; };
  const whole = Number.isInteger(num) && num > 0 && num < 1e9;
  const final = wrap(whole ? num.toLocaleString("en-US") : raw);
  const shown = whole ? wrap(Math.round(num * k).toLocaleString("en-US")) : final;
  const label = String(v.label || "").trim();
  return (
    <Panel scene={scene}>{(h) => {
      const lh = label ? 190 : 0, nh = h - lh - (label ? GAP : 0);
      // Size comes from the final number, so it does not jump while counting.
      const size = fitBlock([final.toUpperCase().replace(/\s+/g, "\u00a0")], W - 96, nh - 120, 620).lines[0].size;
      return (<>
        <div style={{ ...card(GOLD), ...rise(frame, fps, 1), height: nh, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {!whole ? <Big text={final.replace(/(\w)-(?=\d)/g, "$1 to ")} width={W - 112} height={nh - 110} color={NAVY} max={620} /> : <svg width={W} height={nh}><text x={W / 2} y={nh / 2 + (size * capHeight()) / 2} textAnchor="middle" fontFamily={ANTON} fontSize={size} fill={NAVY}>{shown.toUpperCase()}</text></svg>}
        </div>
        {label && <div style={{ ...card(CREAM), ...band, ...rise(frame, fps, 6), height: lh, color: NAVY, fontSize: fitWrap(label, W - 110, 140, 76, 30, 800, 1.12), lineHeight: 1.12 }}>{label}</div>}
      </>);
    }}</Panel>
  );
};

const StampVisual: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const under = stampSub(scene);
  return under ? <div style={{ position: "absolute", left: L, top: BOTTOM - 170, width: W, height: 170, ...card(GOLD), ...band, ...rise(frame, fps, 6), color: NAVY, fontSize: fitWrap(under, W - 110, 130, 64, 28) }}>{under}</div> : null;
};

// A person's words: who said it, what they said, and how sure we are, as three full-width rows.
const Said: React.FC<{ scene: Scene; who: string; text: string; status: string; quote?: boolean }> = ({ scene, who, text, status, quote }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const body = quote ? `“${text}”` : text;
  return (
    <Panel scene={scene}>{(h) => {
      const mh = h - 150 - 130 - GAP * 2;
      return (<>
        <div style={{ ...card(GOLD), ...band, ...rise(frame, fps, 0), height: 150, color: NAVY, fontSize: fitWrap(who, W - 100, 120, 60, 28), lineHeight: 1.12 }}>{who}</div>
        <div style={{ ...card(CREAM), ...band, ...rise(frame, fps, 4), height: mh, padding: "0 56px", color: NAVY, fontSize: fitWrap(body, W - 116, mh - 70, 118, 38, 800, 1.14), lineHeight: 1.14 }}>{body}</div>
        <div style={{ ...card(status === "DENIED" ? RED : NAVY), ...band, ...rise(frame, fps, 9), height: 130, border: `5px solid ${status === "DENIED" ? WHITE : GOLD}`, color: status === "DENIED" ? WHITE : GOLD, fontSize: 52 }}>{status}</div>
      </>);
    }}</Panel>
  );
};

// Equal rows that together fill the card area.
const Rows: React.FC<{ scene: Scene; title: string; rows: { head?: string; text: string }[] }> = ({ scene, title, rows }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Panel scene={scene}>{(h) => {
      const th = title ? 100 : 0, rh = (h - th - GAP * (rows.length - (title ? 0 : 1))) / rows.length;
      const size = Math.min(...rows.map((r) => fitWrap(r.text, W - (r.head ? 80 : 210), rh - (r.head ? 96 : 40), 78, 30)));
      return (<>
        {title && <div style={{ ...card(GOLD), ...band, ...rise(frame, fps, 0), height: th, color: NAVY, fontSize: fitWrap(title, W - 100, 60, 48, 26) }}>{title.toUpperCase()}</div>}
        {rows.map((r, i) => (
          <div key={i} style={{ ...card(CREAM), ...rise(frame, fps, 4 + i * 5), height: rh, display: "flex", flexDirection: r.head ? "column" : "row", justifyContent: r.head ? "center" : "flex-start", alignItems: r.head ? "stretch" : "center", gap: r.head ? 6 : 34, padding: "0 40px", color: NAVY, fontFamily: BARLOW, fontWeight: 800 }}>
            {r.head ? <div style={{ fontSize: 32, color: "#9a6400", whiteSpace: "nowrap" }}>{r.head}</div>
              : <span style={{ width: 92, height: 92, borderRadius: 20, background: GOLD, fontFamily: ANTON, fontWeight: 400, fontSize: 54, lineHeight: "88px", textAlign: "center", flexShrink: 0 }}>{i + 1}</span>}
            <div style={{ fontSize: size, lineHeight: 1.16 }}>{r.text}</div>
          </div>
        ))}
      </>);
    }}</Panel>
  );
};

const OutletsVisual: React.FC<{ scene: Scene; outlets: Outlet[]; total: number }> = ({ scene, outlets, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const side = (l: string) => (/^(?:government|establishment)$/.test(l) ? 0 : l === "independent" ? 1 : /^(?:opposition|anti-establishment|partisan)$/.test(l) ? 2 : 3);
  const count = [0, 0, 0, 0];
  for (const o of outlets) count[side(String(o.leaning || ""))]++;
  const tiles = [["Pro-government", count[0]], ["Independent", count[1]], ["Critical or opposition", count[2]]] as [string, number][];
  const shown = outlets.slice(0, 4);
  return (
    <Panel scene={scene}>{(h) => {
      const th = 210, nh = 44, rh = (h - th - nh - GAP * (shown.length + 1)) / shown.length;
      return (<>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: GAP, height: th }}>
          {tiles.map(([name, n], i) => (
            <div key={i} style={{ ...card(n ? GOLD : "rgba(251,244,228,0.9)"), ...rise(frame, fps, i * 3), color: NAVY, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: BARLOW, fontWeight: 800, textAlign: "center" }}>
              <span style={{ fontFamily: ANTON, fontWeight: 400, fontSize: 96, lineHeight: 1.15 }}>{n}</span>
              <span style={{ fontSize: name.length > 16 ? 25 : 31, lineHeight: 1.1 }}>{name}</span>
            </div>
          ))}
        </div>
        {shown.map((o, i) => (
          <div key={i} style={{ ...card(CREAM), ...rise(frame, fps, 8 + i * 4), height: rh, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 36px", color: NAVY, fontFamily: BARLOW, fontWeight: 800 }}>
            <div>
              <div style={{ fontSize: Math.min(56, rh * 0.42), lineHeight: 1.1, whiteSpace: "nowrap" }}>{o.name}</div>
              <div style={{ fontSize: Math.min(32, rh * 0.26), color: "#9a6400" }}>{LEANING[o.leaning] || "Not rated"}</div>
            </div>
            {o.delayLabel && <span style={{ fontFamily: ANTON, fontWeight: 400, fontSize: 46, padding: "4px 22px", borderRadius: 14, background: o.delayLabel === "First" ? GOLD : "transparent" }}>{o.delayLabel.toUpperCase()}</span>}
          </div>
        ))}
        <div style={{ height: nh, fontFamily: BARLOW, fontWeight: 800, fontSize: 27, color: WHITE, textAlign: "center", textShadow: "0 2px 8px rgba(0,0,0,0.7)" }}>{total > shown.length ? `+${total - shown.length} more on sachhh.com. ` : ""}{count[3] ? `${count[3]} not rated yet. ` : ""}Ratings are our opinion.</div>
      </>);
    }}</Panel>
  );
};

const EndVisual: React.FC<{ scene: Scene; handle: string }> = ({ scene, handle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const beat = 1 + 0.012 * Math.sin(frame / 5);
  const asks = /\?/.test(scene.say);
  return (
    <Panel scene={scene}>{(h) => {
      const bh = 120, mh = h - bh - GAP * 2, half = mh / 2;
      return (<>
        <div style={{ ...card(GOLD), ...rise(frame, fps, 3), height: half, padding: "44px 56px", transform: `scale(${beat})` }}><Big text={asks ? "Answer in the comments" : "Share this with a friend"} width={W - 112} height={half - 88} color={NAVY} max={190} /></div>
        <div style={{ ...card(CREAM), ...rise(frame, fps, 8), height: half, padding: "44px 56px" }}><Big text={`Follow @${handle}`} width={W - 112} height={half - 88} color={NAVY} max={190} /></div>
        <div style={{ ...card("rgba(11,27,56,0.85)"), ...band, ...rise(frame, fps, 12), height: bh, color: WHITE, fontSize: 38 }}>sachhh.com · Made by AI · Ratings are our opinion</div>
      </>);
    }}</Panel>
  );
};

const SceneView: React.FC<{ scene: Scene; index: number; props: ExplainerProps; maps: Record<string, { d: string; hi: boolean }[]> | null }> = ({ scene, index, props, maps }) => {
  const v = scene.visual;
  const body = v.type === "map" ? <MapVisual v={v} shapes={maps?.[String(index)] ?? null} textEnd={Math.round(TOP + layout(scene, captionHeight(scene)).height)} />
    : v.type === "stat" ? <StatVisual scene={scene} />
    : v.type === "quote" ? <Said scene={scene} who={[v.who, v.role].filter(Boolean).join(", ")} text={String(v.text || "")} status="THEIR WORDS" quote />
    : v.type === "claim" ? <Said scene={scene} who={String(v.who || "")} text={String(v.text || "")} status={({ OFFICIAL: "OFFICIAL STATEMENT", CLAIMED: "THIS IS THEIR CLAIM" } as Record<string, string>)[String(v.status || "CLAIMED").toUpperCase()] || String(v.status).toUpperCase()} />
    : v.type === "list" ? <Rows scene={scene} title={String(v.title || "")} rows={(v.items || []).slice(0, 4).map((x: string) => ({ text: x }))} />
    : v.type === "headlines" ? <Rows scene={scene} title="Same story, their headlines" rows={(v.items || []).slice(0, 3).map((r: any) => ({ head: [r.outlet, LEANING[r.leaning || ""]].filter(Boolean).join(" · "), text: r.headline }))} />
    : v.type === "outlets" ? <OutletsVisual scene={scene} outlets={props.outlets} total={props.totalOutlets} />
    : v.type === "end" ? <EndVisual scene={scene} handle={props.handle || "sachhh.pk"} />
    : <StampVisual scene={scene} />;
  return (
    <AbsoluteFill>
      {body}
      <Caption scene={scene} />
      <Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} />
      {v.type !== "end" && <SourceLine text={scene.source} />}
    </AbsoluteFill>
  );
};

export const Explainer: React.FC<ExplainerProps> = (props) => {
  const total = Math.max(1, totalFrames(props));
  const [maps, setMaps] = useState<Record<string, { d: string; hi: boolean }[]> | null>(null);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("fonts and maps"));
  useEffect(() => {
    // Text is measured to fit its box, so nothing is drawn before the fonts are in.
    Promise.all([anton.waitUntilDone(), barlow.waitUntilDone(), nastaliq.waitUntilDone(), props.mapsFile ? fetch(staticFile(props.mapsFile)).then((r) => r.json()) : null])
      .then(([, , , m]) => { setMaps(m); setReady(true); continueRender(handle); });
  }, [props.mapsFile, handle]);
  const bg = props.background || props.scenes.find((s) => s.visual.type === "map" && s.visual.sat)?.visual.sat || null;
  let from = 0;
  return (
    <Bg.Provider value={bg}>
      <AbsoluteFill style={{ background: NAVY }}>
        <Ground total={total} />
        {props.music && <Audio src={staticFile(props.music)} volume={0.1} />}
        {ready && props.scenes.map((scene, i) => {
          const start = from;
          from += scene.frames;
          const accent = ["stat", "stamp", "claim"].includes(scene.visual.type);
          return (
            <Sequence key={i} from={start} durationInFrames={scene.frames}>
              <SceneView scene={scene} index={i} props={props} maps={maps} />
              {scene.vo && <Audio src={staticFile(scene.vo)} />}
              {i > 0 && <Audio src={staticFile("sfx_whoosh.wav")} volume={0.28} />}
              {accent && <Sequence from={6}><Audio src={staticFile("sfx_hit.wav")} volume={0.42} /></Sequence>}
            </Sequence>
          );
        })}
      </AbsoluteFill>
    </Bg.Provider>
  );
};
