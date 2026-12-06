import React, { createContext, useContext, useEffect, useState } from "react";
import {
  AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const { fontFamily: INTER } = loadInter("normal", { weights: ["500", "600", "700", "800"], subsets: ["latin"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: URDU } = loadNastaliq("normal", { weights: ["700"] });

export const FPS = 30;
const BG = "#07130f";
const PANEL = "#0f1f19";
const LINE = "#24382f";
const GREEN = "#1f9d63";
const MINT = "#34d399";
const WHITE = "#f4f7f5";
const MUTED = "#8fa89b";
const DIM = "#4f6359";

type Word = { w: string; s: number; e: number };
type Visual = Record<string, any> & { type: string };
export type Scene = { say: string; highlight: string[]; source: string; visual: Visual; frames: number; vo?: string; words?: Word[] };
export type Outlet = { name: string; leaning: string; delayLabel: string | null };
export type ExplainerProps = {
  scenes: Scene[]; dateLabel: string; outlets: Outlet[]; totalOutlets: number;
  photo: string | null; music: string | null; mapsFile: string | null;
  images?: string[];
};

// When the reel has a photo montage, scene backgrounds turn into a dark see-through overlay.
const MontageOn = createContext(false);
const MONTAGE_STEP = 45; // a new photo every 1.5 s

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
  spring({ frame: frame - delay, fps, config: { damping, stiffness: 140, mass: 0.7 } });

const rise = (frame: number, fps: number, delay = 0) => {
  const s = pop(frame, fps, delay, 20);
  return { opacity: s, transform: `translateY(${(1 - s) * 36}px)` };
};

// ── caption: the spoken sentence, word by word, key words boxed in green ──
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// Short-form style: 2-4 big words at a time, in time with the voice.
function chunks(words: Word[]): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    cur.push(w);
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0);
    if (cur.length >= 4 || chars > 22 || /[.,;:!?]$/.test(w.w)) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}
const Caption: React.FC<{ scene: Scene; big?: boolean; dark?: boolean }> = ({ scene, big, dark }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const words = scene.words?.length ? scene.words : scene.say.split(" ").map((w, i) => ({ w, s: i * 0.28, e: i * 0.28 + 0.25 }));
  const hl = new Set(scene.highlight.flatMap((h) => h.split(/\s+/).map(clean)));
  if (!big) {
    const groups = chunks(words);
    const g = [...groups].reverse().find((c) => t >= c[0].s - 0.06) || groups[0];
    const k = interpolate(t, [g[0].s - 0.06, g[0].s + 0.06], [0.85, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (
      <div style={{ position: "absolute", top: 300, left: 50, right: 50, minHeight: 330, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{
          fontFamily: INTER, fontWeight: 800, fontSize: 92, lineHeight: 1.08, color: WHITE, letterSpacing: -2, textAlign: "center",
          textShadow: "0 4px 24px rgba(0,0,0,0.85), 0 2px 4px rgba(0,0,0,0.9)", transform: `scale(${k})`,
          display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: "0.24em", rowGap: 4,
        }}>
          {g.map((w, i) => {
            const on = t >= w.s - 0.06;
            const isHl = hl.has(clean(w.w));
            return (
              <span key={i} style={{ opacity: on ? 1 : 0.35, ...(isHl ? { background: GREEN, padding: "0 14px", borderRadius: 10, textShadow: "none" } : {}) }}>{w.w}</span>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <div style={{
      position: "absolute", top: big ? 520 : 250, left: 64, right: 64, fontFamily: INTER, fontWeight: 700,
      fontSize: big ? 84 : words.length > 22 ? 50 : words.length > 16 ? 56 : 66, lineHeight: 1.18, color: dark ? BG : WHITE, letterSpacing: -1,
      display: "flex", flexWrap: "wrap", columnGap: "0.26em", rowGap: 6,
    }}>
      {words.map((w, i) => {
        const shown = t >= w.s - 0.06;
        const k = shown ? interpolate(t, [w.s - 0.06, w.s + 0.08], [0, 1], { extrapolateRight: "clamp" }) : 0;
        const isHl = hl.has(clean(w.w));
        return (
          <span key={i} style={{
            opacity: k, transform: `translateY(${(1 - k) * 14}px)`,
            ...(isHl ? { background: dark ? BG : GREEN, color: WHITE, padding: "0 12px", borderRadius: 8, margin: "0 -6px" } : {}),
          }}>{w.w}</span>
        );
      })}
    </div>
  );
};

const Header: React.FC<{ index: number; count: number; dateLabel: string; dark?: boolean }> = ({ index, count, dateLabel, dark }) => (
  <div style={{
    position: "absolute", top: 96, left: 64, right: 64, display: "flex", justifyContent: "space-between", alignItems: "center",
    fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: 3, color: dark ? "rgba(7,19,15,0.7)" : MUTED,
  }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <span style={{ fontFamily: URDU, fontSize: 40, lineHeight: 2.2, color: dark ? BG : WHITE, paddingTop: 6 }}>سچ</span>
      <span>SACHHH · {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}</span>
    </div>
    <span>{dateLabel.toUpperCase()}</span>
  </div>
);

const SourceLine: React.FC<{ text: string }> = ({ text }) => text ? (
  <div style={{
    position: "absolute", bottom: 150, left: 64, right: 64, fontFamily: MONO, fontWeight: 500, fontSize: 22,
    letterSpacing: 2.5, color: MUTED, display: "flex", gap: 14, alignItems: "center",
  }}>
    <span style={{ width: 12, height: 12, background: GREEN, display: "inline-block", flexShrink: 0 }} />
    <span>SOURCE: {text}</span>
  </div>
) : null;

const Tag: React.FC<{ children: React.ReactNode; solid?: boolean; style?: React.CSSProperties }> = ({ children, solid = true, style }) => (
  <span style={{
    fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: 2.5, padding: "8px 14px", borderRadius: 6,
    background: solid ? GREEN : "transparent", color: WHITE, border: solid ? "none" : `2px solid ${WHITE}`, whiteSpace: "nowrap", ...style,
  }}>{children}</span>
);

const Glow: React.FC = () => {
  const montage = useContext(MontageOn);
  if (montage) return <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,19,15,0.9) 0%, rgba(7,19,15,0.5) 30%, rgba(7,19,15,0.45) 55%, rgba(7,19,15,0.88) 85%, rgba(7,19,15,0.95) 100%)" }} />;
  return <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 45% at 50% 66%, rgba(31,157,99,0.20), rgba(7,19,15,0) 70%), ${BG}` }} />;
};

// ── visuals ──
const MapVisual: React.FC<{ v: Visual; shapes: { d: string; hi: boolean }[] | null }> = ({ v, shapes }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const zoom = interpolate(frame, [0, 40], [1.22, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const [px, py] = v.pin;
  const ring = (frame % 36) / 36;
  const tagIn = pop(frame, fps, 14);
  const draw = v.to ? interpolate(frame, [18, 48], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  const curve = v.to ? (() => {
    const [tx, ty] = v.to;
    const mx = (px + tx) / 2, my = Math.min(py, ty) - Math.hypot(tx - px, ty - py) * 0.35;
    return `M${px},${py} Q${mx},${my} ${tx},${ty}`;
  })() : null;
  return (
    <AbsoluteFill style={{ background: BG }}>
      <svg width={1080} height={1920} style={{ position: "absolute", transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }}>
        {(shapes || []).map((s, i) => (
          <path key={i} d={s.d} fill={s.hi ? "#13402d" : "#16231e"} stroke={s.hi ? GREEN : "#2c3d35"} strokeWidth={s.hi ? 3 : 1.6} />
        ))}
        {v.labels?.filter((l: any) => Math.hypot(l.x - px, l.y - py) > 170 && (!v.to || Math.hypot(l.x - v.to[0], l.y - v.to[1]) > 150)).map((l: any, i: number) => (
          <text key={i} x={l.x} y={l.y} textAnchor="middle" fontFamily={MONO} fontSize={26} letterSpacing={10} fill={l.name === "PAKISTAN" ? "#9fd9bd" : DIM}>{l.name}</text>
        ))}
        {curve && <path d={curve} fill="none" stroke={MINT} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />}
        {v.to && draw > 0.95 && <circle cx={v.to[0]} cy={v.to[1]} r={13} fill={WHITE} />}
        <circle cx={px} cy={py} r={18 + ring * 80} fill="none" stroke={MINT} strokeWidth={4} opacity={1 - ring} />
        <circle cx={px} cy={py} r={16} fill={MINT} stroke={BG} strokeWidth={4} />
      </svg>
      <div style={{ position: "absolute", left: px > 700 ? undefined : px + 34, right: px > 700 ? 1080 - px + 34 : undefined, top: py - 24, opacity: tagIn, transform: `scale(${0.8 + tagIn * 0.2})`, transformOrigin: px > 700 ? "right center" : "left center" }}>
        <Tag>{v.label}</Tag>
      </div>
      {v.to && draw > 0.95 && v.toPlace && (
        <div style={{ position: "absolute", left: Math.min(Math.max(v.to[0] - 120, 40), 760), top: v.to[1] + 30 }}><Tag solid={false}>{v.toPlace}</Tag></div>
      )}
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${BG} 0%, rgba(7,19,15,0.92) 30%, rgba(7,19,15,0) 46%, rgba(7,19,15,0) 82%, rgba(7,19,15,0.9) 100%)` }} />
    </AbsoluteFill>
  );
};

const StatVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const raw = String(v.value);
  const num = Number(raw.replace(/,/g, ""));
  const k = interpolate(frame, [4, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const count = Number.isInteger(num) && num > 0 && num < 1e9 ? Math.round(num * k).toLocaleString("en-US") : raw;
  const approx = String(v.approx || "");
  const shown = /more than|over|at least/.test(approx) ? `${count}+` : /nearly|about|around/.test(approx) ? `~${count}` : approx === "up to" ? `≤${count}` : count;
  const s = pop(frame, fps, 2);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 940, left: 64, right: 64, opacity: s }}>
        <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: shown.length > 12 ? 120 : shown.length > 9 ? 150 : shown.length > 6 ? 200 : 300, color: WHITE, letterSpacing: -10, lineHeight: 1 }}>{shown}</div>
        <div style={{ height: 6, width: 160 * s, background: MINT, margin: "34px 0 26px" }} />
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 34, letterSpacing: 5, color: MINT }}>{v.label}</div>
        {v.source && <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: 3, color: MUTED, marginTop: 14 }}>{v.source}</div>}
      </div>
    </AbsoluteFill>
  );
};

const StampVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, 6, 11);
  const text = String(v.text || "").toUpperCase();
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 1060, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{
          transform: `rotate(-4deg) scale(${2 - s})`, opacity: Math.min(1, s * 1.4), border: `8px solid ${MINT}`, borderRadius: 14,
          padding: "16px 36px", fontFamily: INTER, fontWeight: 800, fontSize: text.length > 14 ? 92 : 124, color: WHITE, letterSpacing: -2, textAlign: "center", maxWidth: 960,
        }}>{text}</div>
        {v.sub && <div style={{ ...rise(frame, fps, 16), marginTop: 46, fontFamily: MONO, fontWeight: 500, fontSize: 28, letterSpacing: 3, color: MUTED, textAlign: "center", padding: "0 80px" }}>{String(v.sub).toUpperCase()}</div>}
      </div>
    </AbsoluteFill>
  );
};

const QuoteVisual: React.FC<{ v: Visual; hl: string[] }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ ...rise(frame, fps, 4), position: "absolute", top: 980, left: 64, right: 64, background: WHITE, borderRadius: 26, padding: "44px 48px" }}>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: GREEN }}>{String(v.role || "STATEMENT").toUpperCase()}</div>
        <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: 36, color: BG, marginTop: 8 }}>{v.who}</div>
        <div style={{ fontFamily: INTER, fontWeight: 600, fontSize: 48, lineHeight: 1.25, color: BG, marginTop: 26 }}>“{v.text}”</div>
      </div>
    </AbsoluteFill>
  );
};

const STATUS: Record<string, { bg: string; fg: string; border?: string }> = {
  CONFIRMED: { bg: GREEN, fg: WHITE }, OFFICIAL: { bg: WHITE, fg: BG },
  CLAIMED: { bg: "transparent", fg: WHITE, border: WHITE }, "NOT VERIFIED": { bg: "transparent", fg: WHITE, border: WHITE },
  DENIED: { bg: "#c2413a", fg: WHITE },
};
const ClaimVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const status = String(v.status || "CLAIMED").toUpperCase();
  const st = STATUS[status] || STATUS.CLAIMED;
  const stampIn = pop(frame, fps, 20, 10);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ ...rise(frame, fps, 4), position: "absolute", top: 1020, left: 64, right: 64, background: PANEL, border: `2px solid ${LINE}`, borderLeft: `10px solid ${MINT}`, borderRadius: 18, padding: "40px 44px" }}>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: MINT }}>CLAIM · {String(v.who || "").toUpperCase()}</div>
        <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 50, lineHeight: 1.2, color: WHITE, marginTop: 20 }}>{v.text}</div>
      </div>
      <div style={{ position: "absolute", top: 930, right: 70, transform: `rotate(5deg) scale(${2 - stampIn})`, opacity: Math.min(1, stampIn * 1.4) }}>
        <span style={{ fontFamily: INTER, fontWeight: 800, fontSize: 40, letterSpacing: 1, padding: "10px 22px", borderRadius: 10, background: st.bg, color: st.fg, border: st.border ? `4px solid ${st.border}` : "none" }}>{status}</span>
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
      <div style={{ position: "absolute", top: 960, left: 64, right: 64 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: MINT, marginBottom: 22 }}>{String(v.title || "").toUpperCase()}</div>
        {items.map((it, i) => (
          <div key={i} style={{ ...rise(frame, fps, 6 + i * 7), display: "flex", alignItems: "center", gap: 24, background: PANEL, border: `2px solid ${LINE}`, borderRadius: 14, padding: "22px 28px", marginBottom: 14 }}>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 24, color: MINT }}>{String(i + 1).padStart(2, "0")}</span>
            <span style={{ fontFamily: INTER, fontWeight: 700, fontSize: 42, color: WHITE }}>{it}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const PhotoVisual: React.FC<{ v: Visual; photo: string | null }> = ({ v, photo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (useContext(MontageOn)) return (
    <AbsoluteFill>
      <Glow />
      <div style={{ ...rise(frame, fps, 4), position: "absolute", left: 64, bottom: 330 }}><Tag>{String(v.label || "NEWS").toUpperCase()}</Tag></div>
    </AbsoluteFill>
  );
  const zoom = interpolate(frame, [0, 200], [1.04, 1.14]);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ ...rise(frame, fps, 2), position: "absolute", top: 700, left: 64, right: 64, height: 860, borderRadius: 24, overflow: "hidden", border: `2px solid ${LINE}` }}>
        {photo && <Img src={staticFile(photo)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})` }} />}
        <div style={{ position: "absolute", left: 24, bottom: 24 }}><Tag>{String(v.label || "NEWS PHOTO").toUpperCase()}</Tag></div>
      </div>
    </AbsoluteFill>
  );
};


// Photo-free beat: animated grid panel with the outlet that reported the line.
const GRID_BG = "linear-gradient(rgba(52,211,153,0.09) 2px, transparent 2px), linear-gradient(90deg, rgba(52,211,153,0.09) 2px, transparent 2px)";
const GridCard: React.FC<{ source?: string; index: number }> = ({ source, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shift = frame * 0.6;
  const lit = [(index * 7) % 30, (index * 11 + 4) % 30, (index * 13 + 9) % 30];
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ ...rise(frame, fps, 2), position: "absolute", top: 760, left: 64, right: 64, height: 760, borderRadius: 24, overflow: "hidden", border: `2px solid ${LINE}`, background: PANEL }}>
        <div style={{ position: "absolute", inset: -120, backgroundImage: GRID_BG, backgroundSize: "120px 120px", transform: `translate(${shift % 120}px, ${(shift * 0.5) % 120}px)` }} />
        <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gridTemplateRows: "repeat(5, 1fr)" }}>
          {Array.from({ length: 30 }, (_, i) => (
            <div key={i} style={{ background: lit.includes(i) ? `rgba(52,211,153,${0.10 + 0.08 * Math.sin((frame + i * 9) / 14)})` : "transparent" }} />
          ))}
        </div>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: URDU, fontSize: 300, lineHeight: 2, color: "rgba(52,211,153,0.13)" }}>سچ</div>
        <div style={{ position: "absolute", left: 28, bottom: 28, right: 28 }}>
          <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: 3, color: MUTED, marginBottom: 10 }}>REPORTED BY</div>
          <Tag>{String(source || "NEWS OUTLETS").toUpperCase()}</Tag>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const OutletsVisual: React.FC<{ outlets: Outlet[]; total: number }> = ({ outlets, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = outlets.slice(0, 5);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 820, left: 64, right: 64 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: MINT, marginBottom: 22 }}>WHO REPORTED IT · {total} OUTLETS</div>
        {shown.map((o, i) => {
          const first = o.delayLabel === "First";
          return (
            <div key={i} style={{ ...rise(frame, fps, 4 + i * 6), display: "flex", alignItems: "center", justifyContent: "space-between", background: first ? "#123526" : PANEL, border: `2px solid ${first ? GREEN : LINE}`, borderRadius: 14, padding: "20px 26px", marginBottom: 12 }}>
              <div>
                <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 40, color: WHITE }}>{o.name}</div>
                {LEANING[o.leaning] && <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: 2, color: MUTED, marginTop: 4 }}>{LEANING[o.leaning]}</div>}
              </div>
              {o.delayLabel && (first ? <Tag>FIRST</Tag> : <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, color: MUTED }}>{o.delayLabel}</span>)}
            </div>
          );
        })}
        {total > shown.length && <div style={{ ...rise(frame, fps, 36), fontFamily: MONO, fontSize: 24, letterSpacing: 2, color: MUTED, marginTop: 10 }}>+ {total - shown.length} MORE ON SACHHH.COM</div>}
        <div style={{ ...rise(frame, fps, 40), fontFamily: MONO, fontSize: 18, letterSpacing: 1.5, color: DIM, marginTop: 18 }}>LEANING LABELS ARE SACHHH'S EDITORIAL OPINION</div>
      </div>
    </AbsoluteFill>
  );
};

// Same story, different headlines: each outlet's own words, side by side.
const HeadlinesVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: { outlet: string; headline: string; leaning?: string }[] = (v.items || []).slice(0, 4);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 640, left: 64, right: 64 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: MINT, marginBottom: 22 }}>SAME STORY · THEIR HEADLINES</div>
        {rows.map((r, i) => (
          <div key={i} style={{ ...rise(frame, fps, 6 + i * 10), background: PANEL, border: `2px solid ${LINE}`, borderLeft: `8px solid ${GREEN}`, borderRadius: 14, padding: "18px 26px", marginBottom: 14 }}>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 2.5, color: MINT, marginBottom: 6 }}>
              {r.outlet.toUpperCase()}{LEANING[r.leaning || ""] ? <span style={{ color: DIM }}> · {LEANING[r.leaning || ""]}</span> : null}
            </div>
            <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 34, lineHeight: 1.2, color: WHITE }}>“{r.headline}”</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const EndScene: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: GREEN }}>
      <Caption scene={scene} big dark />
      <div style={{ ...rise(frame, fps, 30), position: "absolute", bottom: 230, left: 64, right: 64 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <span style={{ fontFamily: URDU, fontSize: 76, lineHeight: 2.1, color: WHITE, paddingTop: 10 }}>سچ</span>
          <span style={{ fontFamily: INTER, fontWeight: 800, fontSize: 52, color: WHITE }}>sachhh.com</span>
        </div>
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: 3, color: "rgba(244,247,245,0.85)", marginTop: 6 }}>EVERY SIDE OF PAKISTAN'S NEWS · NO SPIN</div>
      </div>
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{ scene: Scene; index: number; props: ExplainerProps; maps: Record<string, { d: string; hi: boolean }[]> | null }> = ({ scene, index, props, maps }) => {
  const fade = 1;
  const v = scene.visual;
  if (v.type === "end") return <AbsoluteFill style={{ opacity: fade }}><EndScene scene={scene} /><Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} dark /></AbsoluteFill>;
  const body = v.type === "map" ? <MapVisual v={v} shapes={maps?.[String(index)] ?? null} />
    : v.type === "stat" ? <StatVisual v={v} />
    : v.type === "quote" ? <QuoteVisual v={v} hl={scene.highlight} />
    : v.type === "claim" ? <ClaimVisual v={v} />
    : v.type === "list" ? <ListVisual v={v} />
    : v.type === "photo" ? (props.photo ? <PhotoVisual v={v} photo={props.photo} /> : <GridCard source={scene.source} index={index} />)
    : v.type === "headlines" ? <HeadlinesVisual v={v} />
    : v.type === "outlets" ? <OutletsVisual outlets={props.outlets} total={props.totalOutlets} />
    : <StampVisual v={v} />;
  return (
    <AbsoluteFill style={{ background: useContext(MontageOn) ? "transparent" : BG, opacity: fade }}>
      {body}
      <Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} />
      <Caption scene={scene} />
      <SourceLine text={scene.source} />
    </AbsoluteFill>
  );
};

export const Explainer: React.FC<ExplainerProps> = (props) => {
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
            {i > 0 && <Audio src={staticFile("sfx_whoosh.wav")} volume={0.3} />}
            {accent && <Sequence from={6}><Audio src={staticFile("sfx_hit.wav")} volume={0.45} /></Sequence>}
          </Sequence>
        );
      })}
    </AbsoluteFill>
    </MontageOn.Provider>
  );
};
