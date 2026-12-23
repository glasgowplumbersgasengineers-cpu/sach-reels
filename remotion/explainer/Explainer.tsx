import React, { createContext, useContext, useEffect, useState } from "react";
import {
  AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const { fontFamily: INTER } = loadInter("normal", { weights: ["500", "600", "700", "800", "900"], subsets: ["latin"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: URDU } = loadNastaliq("normal", { weights: ["700"] });

export const FPS = 30;
const BG = "#080a09";
const PANEL = "#101614";
const LINE = "#22352c";
const GREEN = "#1a8f58";
const GREEN_DEEP = "#0e5936";
const MINT = "#34d399";
const WHITE = "#ffffff";
const CREAM = "#f6f4ee";
const INK = "#0b0e0d";
const MUTED = "#95aca0";
const DIM = "#52665c";

type Word = { w: string; s: number; e: number };
type Visual = Record<string, any> & { type: string };
export type Scene = { say: string; highlight: string[]; source: string; visual: Visual; frames: number; vo?: string; words?: Word[] };
export type Outlet = { name: string; leaning: string; delayLabel: string | null };
export type ExplainerProps = {
  scenes: Scene[]; dateLabel: string; outlets: Outlet[]; totalOutlets: number;
  photo: string | null; music: string | null; mapsFile: string | null;
  images?: string[];
  handle?: string;
};

const MontageOn = createContext(false);
const MONTAGE_STEP = 45;

const Montage: React.FC<{ images: string[] }> = ({ images }) => {
  const frame = useCurrentFrame();
  const i = Math.floor(frame / MONTAGE_STEP);
  const local = frame - i * MONTAGE_STEP;
  const layer = (n: number, f: number, opacity: number) => {
    const dir = n % 4;
    const z = interpolate(f, [0, MONTAGE_STEP + 10], [1.06, 1.16]);
    const dx = (dir === 0 ? -1 : dir === 1 ? 1 : 0) * interpolate(f, [0, MONTAGE_STEP + 10], [0, 30]);
    const dy = (dir === 2 ? -1 : dir === 3 ? 1 : 0) * interpolate(f, [0, MONTAGE_STEP + 10], [0, 30]);
    return (
      <AbsoluteFill key={n} style={{ opacity }}>
        <Img src={staticFile(images[n % images.length])} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z}) translate(${dx}px, ${dy}px)` }} />
      </AbsoluteFill>
    );
  };
  const fade = interpolate(local, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: BG }}>
      {i > 0 && layer(i - 1, local + MONTAGE_STEP, 1)}
      {layer(i, local, i > 0 ? fade : 1)}
    </AbsoluteFill>
  );
};

export const totalFrames = (p: ExplainerProps) => p.scenes.reduce((n, s) => n + s.frames, 0);

const LEANING: Record<string, string> = {
  government: "PRO-GOVERNMENT", opposition: "PRO-OPPOSITION", establishment: "PRO-ESTABLISHMENT",
  "anti-establishment": "CRITICAL OF ESTABLISHMENT", independent: "INDEPENDENT", partisan: "PARTISAN", unknown: "",
};

const pop = (frame: number, fps: number, delay = 0, damping = 16) =>
  spring({ frame: frame - delay, fps, config: { damping, stiffness: 150, mass: 0.7 } });

const rise = (frame: number, fps: number, delay = 0) => {
  const s = pop(frame, fps, delay, 20);
  // Faintly visible from the first frame: an empty screen at a scene change makes people swipe away.
  return { opacity: 0.3 + 0.7 * s, transform: `translateY(${(1 - s) * 32}px)` };
};

// ── @makingyoulearn-style top-left synced caption: clean full sentence, key words boxed ──
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const Caption: React.FC<{ scene: Scene; endCard?: boolean; hook?: boolean }> = ({ scene, endCard, hook }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const words = scene.words?.length
    ? scene.words
    : scene.say.split(" ").map((w, i) => ({ w, s: i * 0.25, e: i * 0.25 + 0.22 }));
  const hl = new Set((scene.highlight || []).flatMap((h) => h.split(/\s+/).map(clean)).filter(Boolean));

  const fontSize = endCard
    ? (words.length > 14 ? 66 : 78)
    : hook && words.length <= 12 ? 84 // the first line has to stop the scroll
    : (words.length > 22 ? 48 : words.length > 15 ? 54 : 62);

  return (
    <div style={{
      position: "absolute",
      top: endCard ? 470 : 215,
      left: 68,
      right: 68,
      fontFamily: INTER,
      fontWeight: 800,
      fontSize,
      lineHeight: endCard ? 1.16 : 1.22,
      color: WHITE,
      letterSpacing: endCard ? -2 : -1.2,
      display: "flex",
      flexWrap: "wrap",
      columnGap: "0.25em",
      rowGap: endCard ? 12 : 8,
    }}>
      {words.map((w, i) => {
        const shown = t >= w.s - 0.05;
        const k = shown ? interpolate(t, [w.s - 0.05, w.s + 0.07], [0, 1], { extrapolateRight: "clamp" }) : 0;
        const isHl = hl.has(clean(w.w));
        return (
          <span key={i} style={{
            // The whole line is readable at once (most people watch muted); spoken words light up.
            opacity: 0.32 + 0.68 * k,
            transform: `translateY(${(1 - k) * 6}px)`,
            ...(isHl && shown ? {
              background: endCard ? BG : GREEN,
              color: WHITE,
              padding: endCard ? "2px 18px" : "1px 14px",
              borderRadius: 10,
              margin: "0 -4px",
              boxShadow: endCard ? "0 8px 24px rgba(0,0,0,0.3)" : "0 6px 20px rgba(26,143,88,0.35)",
            } : {}),
          }}>
            {w.w}
          </span>
        );
      })}
    </div>
  );
};

const Header: React.FC<{ index: number; count: number; dateLabel: string; endCard?: boolean }> = ({ index, count, dateLabel, endCard }) => (
  <div style={{
    position: "absolute", top: 92, left: 68, right: 68,
    display: "flex", justifyContent: "space-between", alignItems: "center",
    fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3,
    color: endCard ? "rgba(255,255,255,0.85)" : MUTED,
  }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <span style={{ fontFamily: URDU, fontSize: 38, lineHeight: 2.1, color: WHITE, paddingTop: 4 }}>سچ</span>
      <span style={{ color: WHITE }}>SACHHH</span>
      <span style={{ opacity: 0.45 }}>·</span>
      <span>{String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
    </div>
    <span>{dateLabel.toUpperCase()}</span>
  </div>
);

const SourceLine: React.FC<{ text: string }> = ({ text }) => text ? (
  <div style={{
    position: "absolute", bottom: 138, left: 68, right: 68,
    fontFamily: MONO, fontWeight: 700, fontSize: 21, letterSpacing: 2.5,
    color: MUTED, display: "flex", gap: 14, alignItems: "center",
  }}>
    <span style={{ width: 10, height: 10, borderRadius: 2, background: MINT, display: "inline-block", flexShrink: 0 }} />
    <span>SOURCE · {text}</span>
  </div>
) : null;

const Tag: React.FC<{ children: React.ReactNode; solid?: boolean; style?: React.CSSProperties }> = ({ children, solid = true, style }) => (
  <span style={{
    fontFamily: MONO, fontWeight: 700, fontSize: 23, letterSpacing: 2.5,
    padding: "8px 16px", borderRadius: 8,
    background: solid ? GREEN : BG,
    color: WHITE,
    border: solid ? `2px solid ${WHITE}` : `2px solid ${MINT}`,
    whiteSpace: "nowrap",
    boxShadow: "0 8px 20px rgba(0,0,0,0.45)",
    ...style,
  }}>{children}</span>
);

const Glow: React.FC = () => {
  const montage = useContext(MontageOn);
  if (montage) {
    return <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(8,10,9,0.92) 0%, rgba(8,10,9,0.55) 35%, rgba(8,10,9,0.55) 60%, rgba(8,10,9,0.92) 90%, rgba(8,10,9,0.96) 100%)" }} />;
  }
  return (
    <AbsoluteFill style={{
      background: `radial-gradient(ellipse 85% 42% at 50% 72%, rgba(26,143,88,0.24), rgba(8,10,9,0) 72%), ${BG}`,
    }} />
  );
};

// ── visuals ──
const MapVisual: React.FC<{ v: Visual; shapes: { d: string; hi: boolean }[] | null }> = ({ v, shapes }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const zoom = interpolate(frame, [0, v.sat ? 54 : 38], [v.sat ? 1.45 : 1.2, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const [px, py] = v.pin;
  const ring1 = (frame % 36) / 36;
  const ring2 = ((frame + 18) % 36) / 36;
  const tagIn = pop(frame, fps, 12);
  const draw = v.to ? interpolate(frame, [16, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  // The pin's name tag runs sideways from the pin: skip a country name it would cover.
  const tagW = 34 + String(v.label || "").length * 17 + 36;
  const underTag = (l: any) => Math.abs(l.y - py) < 60 && (px > 680 ? l.x > px - tagW - 110 && l.x < px : l.x < px + tagW + 110 && l.x > px);
  const curve = v.to ? (() => {
    const [tx, ty] = v.to;
    const mx = (px + tx) / 2, my = Math.min(py, ty) - Math.hypot(tx - px, ty - py) * 0.35;
    return `M${px},${py} Q${mx},${my} ${tx},${ty}`;
  })() : null;
  return (
    <AbsoluteFill style={{ background: BG }}>
      {v.sat && <Img src={staticFile(v.sat)} style={{ position: "absolute", width: 1080, height: 1920, transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }} />}
      <svg width={1080} height={1920} style={{ position: "absolute", transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }}>
        {(shapes || []).map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill={v.sat ? (s.hi ? "rgba(52,211,153,0.10)" : "rgba(4,8,6,0.42)") : s.hi ? "#103524" : "#121916"}
            stroke={v.sat ? (s.hi ? WHITE : "rgba(255,255,255,0.38)") : s.hi ? MINT : "#24332c"}
            strokeWidth={s.hi ? 3.5 : 1.5}
          />
        ))}
        {v.labels?.filter((l: any) => !underTag(l) && Math.hypot(l.x - px, l.y - py) > 170 && (!v.to || Math.hypot(l.x - v.to[0], l.y - v.to[1]) > 150)).map((l: any, i: number) => (
          <text key={i} x={l.x} y={l.y} textAnchor="middle" fontFamily={MONO} fontSize={24} letterSpacing={9} fill={v.sat ? WHITE : l.name === "PAKISTAN" ? "#a7f3d0" : DIM} {...(v.sat ? { stroke: "rgba(0,0,0,0.75)", strokeWidth: 6, paintOrder: "stroke", fontWeight: 700 } : {})}>{l.name}</text>
        ))}
        {curve && <path d={curve} fill="none" stroke={MINT} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />}
        {v.to && draw > 0.95 && <circle cx={v.to[0]} cy={v.to[1]} r={13} fill={WHITE} stroke={GREEN} strokeWidth={4} />}
        <circle cx={px} cy={py} r={18 + ring1 * 88} fill="none" stroke={MINT} strokeWidth={3.5} opacity={(1 - ring1) * 0.9} />
        <circle cx={px} cy={py} r={18 + ring2 * 88} fill="none" stroke={GREEN} strokeWidth={2.5} opacity={(1 - ring2) * 0.7} />
        <circle cx={px} cy={py} r={15} fill={MINT} stroke={WHITE} strokeWidth={4} />
      </svg>
      <div style={{
        position: "absolute",
        left: px > 680 ? undefined : px + 34,
        right: px > 680 ? 1080 - px + 34 : undefined,
        top: py - 24,
        opacity: tagIn,
        transform: `scale(${0.82 + tagIn * 0.18})`,
        transformOrigin: px > 680 ? "right center" : "left center",
      }}>
        <Tag>{v.label}</Tag>
      </div>
      {v.to && draw > 0.95 && v.toPlace && (
        <div style={{ position: "absolute", left: Math.min(Math.max(v.to[0] - 120, 40), 760), top: v.to[1] + 30 }}>
          <Tag solid={false}>{v.toPlace}</Tag>
        </div>
      )}
      <AbsoluteFill style={{ background: v.sat ? `linear-gradient(180deg, rgba(8,10,9,0.94) 0%, rgba(8,10,9,0.82) 24%, rgba(8,10,9,0) 40%, rgba(8,10,9,0) 84%, rgba(8,10,9,0.92) 100%)` : `linear-gradient(180deg, ${BG} 0%, rgba(8,10,9,0.92) 30%, rgba(8,10,9,0) 46%, rgba(8,10,9,0) 82%, rgba(8,10,9,0.94) 100%)` }} />
    </AbsoluteFill>
  );
};

const StatVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const raw = String(v.value);
  const num = Number(raw.replace(/,/g, ""));
  const k = interpolate(frame, [4, 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const count = Number.isInteger(num) && num > 0 && num < 1e9 ? Math.round(num * k).toLocaleString("en-US") : raw;
  const approx = String(v.approx || "");
  const shown = /more than|over|at least/.test(approx) ? `${count}+` : /nearly|about|around/.test(approx) ? `~${count}` : approx === "up to" ? `≤${count}` : count;
  const s = pop(frame, fps, 2);
  const numSize = shown.length > 12 ? 108 : shown.length > 9 ? 136 : shown.length > 6 ? (/[a-z]/i.test(shown) ? 150 : 176) : 230;
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{
        ...rise(frame, fps, 2),
        position: "absolute", top: 860, left: 68, right: 68,
        background: PANEL,
        border: `2px solid ${LINE}`,
        borderTop: `8px solid ${GREEN}`,
        borderRadius: 24,
        padding: "48px 52px",
        boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
      }}>
        <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: numSize, color: WHITE, letterSpacing: -6, lineHeight: 0.98, whiteSpace: "nowrap" }}>{shown}</div>
        <div style={{ height: 4, width: 140 * s, background: MINT, margin: "30px 0 24px", borderRadius: 2 }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 20 }}>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: 4, color: MINT, lineHeight: 1.25 }}>{v.label}</div>
          {v.source && (
            <span style={{
              fontFamily: MONO, fontWeight: 700, fontSize: 20, letterSpacing: 2.5,
              color: WHITE, background: GREEN, padding: "8px 16px", borderRadius: 8, whiteSpace: "nowrap",
            }}>{v.source}</span>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ── purpose-built animated vector graphics for stamp scenes (never a plain box on black) ──
type GraphicKind = "atom" | "globe" | "radar" | "chart" | "seats" | "signal";

function pickGraphic(text: string, index: number): GraphicKind {
  const t = text.toLowerCase();
  if (/\b(?:nuclear|atomic|iaea|uranium|reactor|enrichment|missile|energy)\b/.test(t)) return "atom";
  if (/\b(?:escalat|tension|strike|attack|military|army|border|militant|police|war|terror|ceasefire|conflict|threat|stability)\b/.test(t)) return "radar";
  if (/\b(?:rupee|tariff|imf|petrol|oil|price|economy|budget|tax|export|trade|billion|million|inflation|market|bank|debt|loan|hike)\b/.test(t)) return "chart";
  if (/\b(?:parliament|senate|assembly|vote|election|court|judge|bench|bill|law|minister|cabinet|party|seat|coalition)\b/.test(t)) return "seats";
  if (/\b(?:united nations|unsc|diplomac|ambassador|treaty|summit|world|global|foreign|international|dialogue|briefing)\b/.test(t)) return "globe";
  const cycle: GraphicKind[] = ["globe", "radar", "signal", "seats", "chart"];
  return cycle[index % cycle.length];
}

// The line must move the way the story does: a rising chart behind a price cut is misleading.
// Unclear or mixed direction = a flat line.
const trendOf = (say: string): "up" | "down" | "flat" => {
  const up = /\b(?:ris(?:e|es|ing)|rose|hik\w*|increas\w*|surg\w*|jump\w*|climb\w*|gain\w*|grow\w*|grew|soar\w*|higher|up)\b/i.test(say);
  const down = /\b(?:cuts?|cutting|fall\w*|fell|drop\w*|decreas\w*|declin\w*|lower\w*|slash\w*|reduc\w*|plung\w*|down|slid\w*|eas(?:es|ed))\b/i.test(say);
  return up === down ? "flat" : up ? "up" : "down";
};
const CHART = {
  up: { line: "M40,230 L125,195 L205,212 L295,132 L385,148 L475,68", y: 68 },
  down: { line: "M40,68 L125,103 L205,86 L295,166 L385,150 L475,230", y: 230 },
  flat: { line: "M40,150 L475,150", y: 150 },
};

const TopicGraphic: React.FC<{ kind: GraphicKind; say?: string }> = ({ kind, say = "" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, 2, 18);
  const rot = frame * 1.1;

  if (kind === "atom") {
    const a1 = (frame * 3.2 * Math.PI) / 180;
    const a2 = ((frame * 3.2 + 120) * Math.PI) / 180;
    const a3 = ((frame * 3.2 + 240) * Math.PI) / 180;
    return (
      <svg width={440} height={360} viewBox="0 0 440 360" style={{ opacity: s, transform: `scale(${0.86 + s * 0.14})` }}>
        <defs>
          <radialGradient id="atomGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={MINT} stopOpacity="0.45" />
            <stop offset="100%" stopColor={MINT} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={220} cy={180} r={140} fill="url(#atomGlow)" />
        {[0, 60, 120].map((deg, idx) => (
          <g key={idx} transform={`rotate(${deg + frame * 0.35} 220 180)`}>
            <ellipse cx={220} cy={180} rx={155} ry={58} fill="none" stroke={MINT} strokeWidth={3} strokeOpacity={0.65} />
          </g>
        ))}
        <circle cx={220 + Math.cos(a1) * 155} cy={180 + Math.sin(a1) * 58} r={9} fill={WHITE} />
        <circle cx={220 + Math.cos(a2) * 110} cy={180 + Math.sin(a2) * 110} r={8} fill={MINT} />
        <circle cx={220 + Math.cos(a3) * 130} cy={180 + Math.sin(a3) * 85} r={8} fill={WHITE} />
        <circle cx={220} cy={180} r={24} fill={GREEN} stroke={WHITE} strokeWidth={4} />
        <circle cx={220} cy={180} r={8} fill={WHITE} />
      </svg>
    );
  }

  if (kind === "globe") {
    const pulse = (frame % 45) / 45;
    return (
      <svg width={440} height={360} viewBox="0 0 440 360" style={{ opacity: s, transform: `scale(${0.88 + s * 0.12})` }}>
        <defs>
          <radialGradient id="globeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={GREEN} stopOpacity="0.42" />
            <stop offset="100%" stopColor={GREEN} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={220} cy={180} r={160} fill="url(#globeGlow)" />
        <circle cx={220} cy={180} r={130} fill="#0c1c15" stroke={MINT} strokeWidth={3.5} />
        {[-75, -35, 0, 35, 75].map((dy, i) => {
          const rx = Math.sqrt(Math.max(100, 130 * 130 - dy * dy));
          return <ellipse key={i} cx={220} cy={180 + dy} rx={rx} ry={Math.max(8, rx * 0.16)} fill="none" stroke={MINT} strokeWidth={1.6} strokeOpacity={0.42} />;
        })}
        {[0.25, 0.58, 0.88].map((k, i) => {
          const w = Math.abs(Math.sin((rot * 0.02) + i * 1.1)) * 124;
          return <ellipse key={i} cx={220} cy={180} rx={Math.max(12, w)} ry={130} fill="none" stroke={MINT} strokeWidth={1.8} strokeOpacity={0.5} />;
        })}
        {/* Pulsing diplomatic nodes + arc */}
        <path d="M150,155 Q220,95 292,165" fill="none" stroke={WHITE} strokeWidth={3.5} strokeDasharray="6 6" />
        <circle cx={150} cy={155} r={8 + pulse * 18} fill="none" stroke={MINT} strokeWidth={2.5} opacity={1 - pulse} />
        <circle cx={150} cy={155} r={8} fill={MINT} stroke={WHITE} strokeWidth={2.5} />
        <circle cx={292} cy={165} r={8 + pulse * 18} fill="none" stroke={WHITE} strokeWidth={2.5} opacity={1 - pulse} />
        <circle cx={292} cy={165} r={8} fill={WHITE} stroke={GREEN} strokeWidth={2.5} />
      </svg>
    );
  }

  if (kind === "radar") {
    const sweep = (frame * 4.2) % 360;
    const rad = (sweep * Math.PI) / 180;
    const pulse = (frame % 32) / 32;
    return (
      <svg width={440} height={360} viewBox="0 0 440 360" style={{ opacity: s, transform: `scale(${0.88 + s * 0.12})` }}>
        <circle cx={220} cy={180} r={140} fill="#0b1712" stroke={LINE} strokeWidth={2.5} />
        <circle cx={220} cy={180} r={100} fill="none" stroke={MINT} strokeWidth={1.6} strokeOpacity={0.35} />
        <circle cx={220} cy={180} r={60} fill="none" stroke={MINT} strokeWidth={1.6} strokeOpacity={0.45} />
        <line x1={80} y1={180} x2={360} y2={180} stroke={MINT} strokeWidth={1.2} strokeOpacity={0.3} />
        <line x1={220} y1={40} x2={220} y2={320} stroke={MINT} strokeWidth={1.2} strokeOpacity={0.3} />
        <line x1={220} y1={180} x2={220 + Math.cos(rad) * 138} y2={180 + Math.sin(rad) * 138} stroke={MINT} strokeWidth={4} strokeLinecap="round" />
        <circle cx={274} cy={132} r={8 + pulse * 20} fill="none" stroke={MINT} strokeWidth={2.5} opacity={1 - pulse} />
        <circle cx={274} cy={132} r={7} fill={WHITE} />
        <circle cx={170} cy={224} r={6} fill={MINT} />
        <circle cx={220} cy={180} r={10} fill={GREEN} stroke={WHITE} strokeWidth={3} />
      </svg>
    );
  }

  if (kind === "chart") {
    const chart = CHART[trendOf(say)];
    const draw = interpolate(frame, [4, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
    return (
      <svg width={520} height={300} viewBox="0 0 520 300" style={{ opacity: s }}>
        <defs>
          <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={MINT} stopOpacity="0.4" />
            <stop offset="100%" stopColor={MINT} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[60, 120, 180, 240].map((y, i) => (
          <line key={i} x1={30} y1={y} x2={490} y2={y} stroke={LINE} strokeWidth={1.5} strokeDasharray="6 8" />
        ))}
        <path d={`${chart.line} L475,260 L40,260 Z`} fill="url(#chartFill)" opacity={draw} />
        <path d={chart.line} fill="none" stroke={MINT} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
        {draw > 0.9 && (
          <>
            <circle cx={475} cy={chart.y} r={18} fill={MINT} opacity={0.3} />
            <circle cx={475} cy={chart.y} r={9} fill={WHITE} stroke={GREEN} strokeWidth={4} />
          </>
        )}
      </svg>
    );
  }

  if (kind === "seats") {
    const litCount = Math.round(interpolate(frame, [4, 34], [0, 34], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    return (
      <svg width={520} height={260} viewBox="0 0 520 260" style={{ opacity: s }}>
        {Array.from({ length: 50 }, (_, i) => {
          const col = i % 10;
          const row = Math.floor(i / 10);
          const lit = i < litCount;
          return (
            <circle
              key={i}
              cx={52 + col * 46}
              cy={40 + row * 44}
              r={13}
              fill={lit ? (i % 7 === 0 ? WHITE : MINT) : "#17241e"}
              stroke={lit ? GREEN : LINE}
              strokeWidth={2}
            />
          );
        })}
      </svg>
    );
  }

  // signal
  const r1 = (frame % 42) / 42;
  const r2 = ((frame + 21) % 42) / 42;
  return (
    <svg width={440} height={320} viewBox="0 0 440 320" style={{ opacity: s }}>
      <circle cx={220} cy={160} r={26 + r1 * 120} fill="none" stroke={MINT} strokeWidth={3.5} opacity={(1 - r1) * 0.85} />
      <circle cx={220} cy={160} r={26 + r2 * 120} fill="none" stroke={GREEN} strokeWidth={3} opacity={(1 - r2) * 0.75} />
      <circle cx={220} cy={160} r={28} fill={GREEN} stroke={WHITE} strokeWidth={4} />
      <circle cx={220} cy={160} r={10} fill={WHITE} />
    </svg>
  );
};

const GRAPHIC_LABEL: Record<GraphicKind, string> = {
  atom: "NUCLEAR & ENERGY WATCH",
  globe: "DIPLOMACY & GLOBAL BRIEFING",
  radar: "REGIONAL SECURITY MONITOR",
  chart: "ECONOMIC IMPACT",
  seats: "PARLIAMENT & POLICY",
  signal: "LIVE REPORTING",
};

// High-impact @makingyoulearn tilted white-bordered brand stamp pill + animated topic graphic
const StampVisual: React.FC<{ v: Visual; say: string; index: number }> = ({ v, say, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, 5, 12);
  const text = String(v.text || "").toUpperCase();
  const kind = pickGraphic(`${text} ${v.sub || ""} ${say}`, index);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{
        position: "absolute", top: 660, left: 48, right: 48,
        display: "flex", flexDirection: "column", alignItems: "center",
      }}>
        <div style={{
          ...rise(frame, fps, 0),
          fontFamily: MONO, fontWeight: 700, fontSize: 19, letterSpacing: 4,
          color: MINT, background: "rgba(26,143,88,0.14)", border: `1.5px solid ${LINE}`,
          padding: "6px 18px", borderRadius: 999, marginBottom: 14,
        }}>
          ● {GRAPHIC_LABEL[kind]}
        </div>
        <div style={{ transform: "scale(1.08)" }}>
          <TopicGraphic kind={kind} say={say} />
        </div>
        <div style={{
          marginTop: 20,
          transform: `rotate(-2.5deg) scale(${1.5 - s * 0.5})`,
          opacity: Math.min(1, s * 1.4),
          background: GREEN,
          border: `6px solid ${WHITE}`,
          borderRadius: 16,
          padding: "18px 42px",
          boxShadow: "0 24px 60px rgba(26,143,88,0.45), 0 12px 30px rgba(0,0,0,0.55)",
          fontFamily: INTER, fontWeight: 900,
          fontSize: text.length > 18 ? 64 : text.length > 12 ? 82 : 102,
          color: WHITE, letterSpacing: -2, textAlign: "center", maxWidth: 940, lineHeight: 1.05,
        }}>{text}</div>
        {v.sub && (
          <div style={{
            ...rise(frame, fps, 14),
            marginTop: 34, fontFamily: MONO, fontWeight: 700, fontSize: 25, letterSpacing: 4,
            color: MUTED, textAlign: "center", padding: "0 60px", lineHeight: 1.35,
          }}>{String(v.sub).toUpperCase()}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// Warm editorial cream quote card with key phrase boxed in SACH Green
const QuoteVisual: React.FC<{ v: Visual; hl: string[] }> = ({ v, hl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const hlSet = new Set((hl || []).flatMap((h) => h.split(/\s+/).map(clean)).filter(Boolean));
  const qWords = String(v.text || "").split(/\s+/);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{
        ...rise(frame, fps, 4),
        position: "absolute", top: 880, left: 68, right: 68,
        background: CREAM, borderRadius: 24, padding: "44px 48px",
        boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
        borderTop: `8px solid ${GREEN}`,
      }}>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 21, letterSpacing: 3, color: GREEN }}>{String(v.role || "DIRECT QUOTE").toUpperCase()}</div>
        <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: 36, color: INK, marginTop: 6 }}>{v.who}</div>
        <div style={{
          fontFamily: INTER, fontWeight: 700, fontSize: qWords.length > 18 ? 40 : 46,
          lineHeight: 1.28, color: INK, marginTop: 24,
          display: "flex", flexWrap: "wrap", columnGap: "0.24em", rowGap: 6,
        }}>
          <span>“</span>
          {qWords.map((w, i) => {
            const isHl = hlSet.has(clean(w));
            return (
              <span key={i} style={isHl ? { background: GREEN, color: WHITE, padding: "0 10px", borderRadius: 8 } : undefined}>{w}</span>
            );
          })}
          <span>”</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const STATUS: Record<string, { bg: string; fg: string; border: string }> = {
  CONFIRMED: { bg: GREEN, fg: WHITE, border: WHITE },
  OFFICIAL: { bg: WHITE, fg: INK, border: WHITE },
  CLAIMED: { bg: BG, fg: WHITE, border: WHITE },
  "NOT VERIFIED": { bg: BG, fg: WHITE, border: MINT },
  DENIED: { bg: "#b91c1c", fg: WHITE, border: WHITE },
};

const ClaimVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const status = String(v.status || "CLAIMED").toUpperCase();
  const st = STATUS[status] || STATUS.CLAIMED;
  const stampIn = pop(frame, fps, 16, 11);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{
        ...rise(frame, fps, 4),
        position: "absolute", top: 920, left: 68, right: 68,
        background: PANEL, border: `2px solid ${LINE}`, borderLeft: `10px solid ${GREEN}`,
        borderRadius: 20, padding: "44px 46px",
        boxShadow: "0 28px 64px rgba(0,0,0,0.5)",
      }}>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: MINT }}>CLAIM · {String(v.who || "").toUpperCase()}</div>
        <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 48, lineHeight: 1.22, color: WHITE, marginTop: 18 }}>{v.text}</div>
      </div>
      <div style={{ position: "absolute", top: 865, right: 80, transform: `rotate(4deg) scale(${1.6 - stampIn * 0.6})`, opacity: Math.min(1, stampIn * 1.4) }}>
        <span style={{
          fontFamily: INTER, fontWeight: 900, fontSize: 36, letterSpacing: 1.5,
          padding: "10px 24px", borderRadius: 10,
          background: st.bg, color: st.fg, border: `4px solid ${st.border}`,
          boxShadow: "0 14px 32px rgba(0,0,0,0.5)",
        }}>{status}</span>
      </div>
    </AbsoluteFill>
  );
};

const ListVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items: string[] = (v.items || []).slice(0, 4);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 840, left: 68, right: 68 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: 4, color: MINT, marginBottom: 22 }}>{String(v.title || "").toUpperCase()}</div>
        {items.map((it, i) => (
          <div key={i} style={{
            ...rise(frame, fps, 5 + i * 6),
            display: "flex", alignItems: "center", gap: 24,
            background: PANEL, border: `2px solid ${LINE}`, borderRadius: 16,
            padding: "22px 28px", marginBottom: 14,
          }}>
            <span style={{
              fontFamily: MONO, fontWeight: 700, fontSize: 22, color: WHITE,
              background: GREEN, padding: "6px 12px", borderRadius: 8, flexShrink: 0,
            }}>{String(i + 1).padStart(2, "0")}</span>
            <span style={{ fontFamily: INTER, fontWeight: 700, fontSize: 40, color: WHITE, lineHeight: 1.2 }}>{it}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const PhotoVisual: React.FC<{ v: Visual; photo: string | null }> = ({ v, photo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (useContext(MontageOn)) {
    return (
      <AbsoluteFill>
        <Glow />
        <div style={{ ...rise(frame, fps, 4), position: "absolute", left: 68, bottom: 320 }}><Tag>{String(v.label || "NEWS").toUpperCase()}</Tag></div>
      </AbsoluteFill>
    );
  }
  const zoom = interpolate(frame, [0, 200], [1.03, 1.12]);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{
        ...rise(frame, fps, 2),
        position: "absolute", top: 740, left: 68, right: 68, height: 820,
        borderRadius: 24, overflow: "hidden", border: `3px solid ${LINE}`,
        boxShadow: "0 30px 70px rgba(0,0,0,0.55)",
      }}>
        {photo && <Img src={staticFile(photo)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})` }} />}
        <div style={{ position: "absolute", left: 24, bottom: 24 }}><Tag>{String(v.label || "NEWS PHOTO").toUpperCase()}</Tag></div>
      </div>
    </AbsoluteFill>
  );
};

// Ground News-style Animated Bias Spectrum + Coverage Timing Breakdown
const OutletsVisual: React.FC<{ outlets: Outlet[]; total: number }> = ({ outlets, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = outlets.slice(0, 4);

  let gov = 0, ind = 0, opp = 0;
  for (const o of outlets) {
    const l = String(o.leaning || "").toLowerCase();
    if (l === "government" || l === "establishment") gov++;
    else if (l === "opposition" || l === "anti-establishment" || l === "partisan") opp++;
    else ind++;
  }
  const n = gov + ind + opp || 1;
  const govPct = Math.round((gov / n) * 100);
  const indPct = Math.round((ind / n) * 100);
  const oppPct = Math.max(0, 100 - govPct - indPct);
  const barK = interpolate(frame, [4, 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });

  const blindspot = gov === 0 && opp === 0
    ? `ALL ${total} INDEPENDENT`
    : gov === 0
      ? "BLINDSPOT · NO PRO-GOVT"
      : opp === 0
        ? "BLINDSPOT · NO OPPOSITION"
        : "MULTI-ANGLE COVERAGE";

  const dotColor = (leaning: string) => {
    const l = String(leaning || "").toLowerCase();
    if (l === "government" || l === "establishment") return "#6ee7b7";
    if (l === "opposition" || l === "anti-establishment" || l === "partisan") return WHITE;
    return GREEN;
  };

  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 690, left: 68, right: 68 }}>
        {/* Ground News-style Bias Spectrum Card */}
        <div style={{
          ...rise(frame, fps, 0),
          background: PANEL, border: `2px solid ${LINE}`, borderTop: `6px solid ${GREEN}`,
          borderRadius: 20, padding: "26px 30px", marginBottom: 22,
          boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: MINT }}>BIAS SPECTRUM · {total} OUTLETS</span>
            <span style={{
              fontFamily: MONO, fontWeight: 700, fontSize: 17, letterSpacing: 2,
              background: BG, color: WHITE, border: `2px solid ${MINT}`, borderRadius: 8, padding: "5px 12px",
            }}>{blindspot}</span>
          </div>

          {/* Animated Segmented Bar */}
          <div style={{ display: "flex", height: 28, borderRadius: 10, overflow: "hidden", background: "#0b110f", gap: 4 }}>
            {gov > 0 && <div style={{ width: `${govPct * barK}%`, background: "#6ee7b7" }} />}
            {ind > 0 && <div style={{ width: `${indPct * barK}%`, background: GREEN }} />}
            {opp > 0 && <div style={{ width: `${oppPct * barK}%`, background: WHITE }} />}
          </div>

          {/* Legend */}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, fontFamily: MONO, fontWeight: 700, fontSize: 19, letterSpacing: 1.5 }}>
            <span style={{ color: "#6ee7b7" }}>● PRO-GOVT {govPct}%</span>
            <span style={{ color: MINT }}>● INDEPENDENT {indPct}%</span>
            <span style={{ color: WHITE }}>● OPPOSITION {oppPct}%</span>
          </div>
        </div>

        {/* Who Broke It First + Timings */}
        <div style={{ ...rise(frame, fps, 8), fontFamily: MONO, fontWeight: 700, fontSize: 20, letterSpacing: 3, color: MUTED, marginBottom: 14 }}>COVERAGE TIMELINE</div>
        {shown.map((o, i) => {
          const first = o.delayLabel === "First";
          return (
            <div key={i} style={{
              ...rise(frame, fps, 10 + i * 5),
              display: "flex", alignItems: "center", justifyContent: "space-between",
              background: first ? "#113324" : PANEL,
              border: `2px solid ${first ? MINT : LINE}`,
              borderRadius: 14, padding: "16px 24px", marginBottom: 10,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <span style={{ width: 14, height: 14, borderRadius: 999, background: dotColor(o.leaning), flexShrink: 0 }} />
                <div>
                  <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: 34, color: WHITE }}>{o.name}</div>
                  {LEANING[o.leaning] && <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 16, letterSpacing: 2, color: MUTED, marginTop: 2 }}>{LEANING[o.leaning]}</div>}
                </div>
              </div>
              {o.delayLabel && (first ? <Tag>FIRST</Tag> : <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 26, color: MUTED }}>{o.delayLabel}</span>)}
            </div>
          );
        })}
        <div style={{ ...rise(frame, fps, 34), fontFamily: MONO, fontSize: 16, letterSpacing: 1.5, color: DIM, marginTop: 12 }}>
          {total > shown.length ? `+${total - shown.length} MORE ON SACHHH.COM · ` : ""}LEANING LABELS ARE SACHHH'S EDITORIAL OPINION
        </div>
      </div>
    </AbsoluteFill>
  );
};

const HeadlinesVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: { outlet: string; headline: string; leaning?: string }[] = (v.items || []).slice(0, 4);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 690, left: 68, right: 68 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: 4, color: MINT, marginBottom: 20 }}>SAME STORY · DIFFERENT HEADLINES</div>
        {rows.map((r, i) => (
          <div key={i} style={{
            ...rise(frame, fps, 5 + i * 8),
            background: PANEL, border: `2px solid ${LINE}`, borderLeft: `8px solid ${GREEN}`,
            borderRadius: 16, padding: "18px 26px", marginBottom: 14,
          }}>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 21, letterSpacing: 2.5, color: MINT, marginBottom: 6 }}>
              {r.outlet.toUpperCase()}{LEANING[r.leaning || ""] ? <span style={{ color: DIM }}> · {LEANING[r.leaning || ""]}</span> : null}
            </div>
            <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 33, lineHeight: 1.22, color: WHITE }}>“{r.headline}”</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const EndScene: React.FC<{ scene: Scene; handle?: string }> = ({ scene, handle = "sachhh.news" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{
      background: `radial-gradient(ellipse 95% 65% at 50% 42%, ${GREEN} 0%, ${GREEN_DEEP} 100%)`,
    }}>
      <Caption scene={scene} endCard />
      <div style={{ ...rise(frame, fps, 24), position: "absolute", bottom: 230, left: 68, right: 68 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <span style={{ fontFamily: URDU, fontSize: 72, lineHeight: 2.1, color: WHITE, paddingTop: 10 }}>سچ</span>
          <div>
            <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: 48, color: WHITE, letterSpacing: -1 }}>@{handle}</div>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "rgba(255,255,255,0.85)", marginTop: 4 }}>FOLLOW FOR THE NEXT STORY · SACHHH.COM</div>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "rgba(255,255,255,0.85)", marginTop: 6 }}>MADE BY AI · RATINGS ARE OUR OPINION</div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{ scene: Scene; index: number; props: ExplainerProps; maps: Record<string, { d: string; hi: boolean }[]> | null }> = ({ scene, index, props, maps }) => {
  const v = scene.visual;
  if (v.type === "end") {
    return (
      <AbsoluteFill>
        <EndScene scene={scene} handle={props.handle} />
        <Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} endCard />
      </AbsoluteFill>
    );
  }
  const fallbackText = String(v.label || scene.highlight?.[0] || "KEY DETAIL").toUpperCase().slice(0, 24);
  const fallbackStamp = {
    type: "stamp",
    text: fallbackText,
    sub: scene.source && scene.source.toUpperCase() !== fallbackText ? scene.source : "",
  };
  const body = v.type === "map" ? <MapVisual v={v} shapes={maps?.[String(index)] ?? null} />
    : v.type === "stat" ? <StatVisual v={v} />
    : v.type === "quote" ? <QuoteVisual v={v} hl={scene.highlight} />
    : v.type === "claim" ? <ClaimVisual v={v} />
    : v.type === "list" ? <ListVisual v={v} />
    : v.type === "photo" ? (props.photo ? <PhotoVisual v={v} photo={props.photo} /> : <StampVisual v={fallbackStamp} say={scene.say} index={index} />)
    : v.type === "headlines" ? <HeadlinesVisual v={v} />
    : v.type === "outlets" ? <OutletsVisual outlets={props.outlets} total={props.totalOutlets} />
    : <StampVisual v={v} say={scene.say} index={index} />;

  return (
    <AbsoluteFill style={{ background: useContext(MontageOn) ? "transparent" : BG }}>
      {body}
      <Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} />
      <Caption scene={scene} hook={index === 0} />
      <SourceLine text={scene.source} />
    </AbsoluteFill>
  );
};

export const Explainer: React.FC<ExplainerProps> = (props) => {
  const frame = useCurrentFrame();
  const total = Math.max(1, totalFrames(props));
  const pct = Math.min(100, (frame / total) * 100);
  const [maps, setMaps] = useState<Record<string, { d: string; hi: boolean }[]> | null>(null);
  const [handle] = useState(() => (props.mapsFile ? delayRender("maps") : null));
  useEffect(() => {
    if (!props.mapsFile || handle === null) return;
    fetch(staticFile(props.mapsFile)).then((r) => r.json()).then((m) => { setMaps(m); continueRender(handle); });
  }, [props.mapsFile, handle]);
  let from = 0;
  return (
    <MontageOn.Provider value={!!props.images?.length}>
      <AbsoluteFill style={{ background: BG }}>
        {props.images?.length ? <Montage images={props.images} /> : null}
        {props.music && <Audio src={staticFile(props.music)} volume={0.1} />}
        {props.scenes.map((scene, i) => {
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
        {/* Sleek top retention progress bar across the full reel */}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: "rgba(255,255,255,0.10)", zIndex: 50 }}>
          <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg, ${GREEN}, ${MINT})` }} />
        </div>
      </AbsoluteFill>
    </MontageOn.Provider>
  );
};
