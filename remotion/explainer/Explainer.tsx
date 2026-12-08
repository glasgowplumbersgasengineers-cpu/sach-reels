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
  return { opacity: s, transform: `translateY(${(1 - s) * 32}px)` };
};

// ── @makingyoulearn-style top-left synced caption: clean full sentence, key words boxed ──
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const Caption: React.FC<{ scene: Scene; endCard?: boolean }> = ({ scene, endCard }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const words = scene.words?.length
    ? scene.words
    : scene.say.split(" ").map((w, i) => ({ w, s: i * 0.25, e: i * 0.25 + 0.22 }));
  const hl = new Set((scene.highlight || []).flatMap((h) => h.split(/\s+/).map(clean)).filter(Boolean));

  const fontSize = endCard
    ? (words.length > 14 ? 66 : 78)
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
            opacity: k,
            transform: `translateY(${(1 - k) * 10}px)`,
            ...(isHl ? {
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
  const zoom = interpolate(frame, [0, 38], [1.2, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const [px, py] = v.pin;
  const ring1 = (frame % 36) / 36;
  const ring2 = ((frame + 18) % 36) / 36;
  const tagIn = pop(frame, fps, 12);
  const draw = v.to ? interpolate(frame, [16, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  const curve = v.to ? (() => {
    const [tx, ty] = v.to;
    const mx = (px + tx) / 2, my = Math.min(py, ty) - Math.hypot(tx - px, ty - py) * 0.35;
    return `M${px},${py} Q${mx},${my} ${tx},${ty}`;
  })() : null;
  return (
    <AbsoluteFill style={{ background: BG }}>
      <svg width={1080} height={1920} style={{ position: "absolute", transform: `scale(${zoom})`, transformOrigin: `${px}px ${py}px` }}>
        {(shapes || []).map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill={s.hi ? "#103524" : "#121916"}
            stroke={s.hi ? MINT : "#24332c"}
            strokeWidth={s.hi ? 3.5 : 1.5}
          />
        ))}
        {v.labels?.filter((l: any) => Math.hypot(l.x - px, l.y - py) > 170 && (!v.to || Math.hypot(l.x - v.to[0], l.y - v.to[1]) > 150)).map((l: any, i: number) => (
          <text key={i} x={l.x} y={l.y} textAnchor="middle" fontFamily={MONO} fontSize={24} letterSpacing={9} fill={l.name === "PAKISTAN" ? "#a7f3d0" : DIM}>{l.name}</text>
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
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${BG} 0%, rgba(8,10,9,0.92) 30%, rgba(8,10,9,0) 46%, rgba(8,10,9,0) 82%, rgba(8,10,9,0.94) 100%)` }} />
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
  const numSize = shown.length > 12 ? 108 : shown.length > 9 ? 136 : shown.length > 6 ? 176 : 230;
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
        <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: numSize, color: WHITE, letterSpacing: -6, lineHeight: 0.98 }}>{shown}</div>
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

// High-impact @makingyoulearn tilted white-bordered brand stamp pill
const StampVisual: React.FC<{ v: Visual }> = ({ v }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = pop(frame, fps, 5, 12);
  const text = String(v.text || "").toUpperCase();
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 960, left: 48, right: 48, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{
          transform: `rotate(-2.5deg) scale(${1.55 - s * 0.55})`,
          opacity: Math.min(1, s * 1.4),
          background: GREEN,
          border: `6px solid ${WHITE}`,
          borderRadius: 16,
          padding: "20px 44px",
          boxShadow: "0 24px 60px rgba(26,143,88,0.45), 0 12px 30px rgba(0,0,0,0.55)",
          fontFamily: INTER, fontWeight: 900,
          fontSize: text.length > 16 ? 76 : text.length > 10 ? 96 : 114,
          color: WHITE, letterSpacing: -2, textAlign: "center", maxWidth: 940, lineHeight: 1.05,
        }}>{text}</div>
        {v.sub && (
          <div style={{
            ...rise(frame, fps, 14),
            marginTop: 42, fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 4,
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

const OutletsVisual: React.FC<{ outlets: Outlet[]; total: number }> = ({ outlets, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = outlets.slice(0, 5);
  return (
    <AbsoluteFill>
      <Glow />
      <div style={{ position: "absolute", top: 790, left: 68, right: 68 }}>
        <div style={{ ...rise(frame, fps, 0), fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: 4, color: MINT, marginBottom: 20 }}>WHO REPORTED IT · {total} OUTLETS</div>
        {shown.map((o, i) => {
          const first = o.delayLabel === "First";
          return (
            <div key={i} style={{
              ...rise(frame, fps, 4 + i * 5),
              display: "flex", alignItems: "center", justifyContent: "space-between",
              background: first ? "#113324" : PANEL,
              border: `2px solid ${first ? MINT : LINE}`,
              borderRadius: 16, padding: "20px 26px", marginBottom: 12,
            }}>
              <div>
                <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: 38, color: WHITE }}>{o.name}</div>
                {LEANING[o.leaning] && <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: 2, color: MUTED, marginTop: 4 }}>{LEANING[o.leaning]}</div>}
              </div>
              {o.delayLabel && (first ? <Tag>FIRST</Tag> : <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 28, color: MUTED }}>{o.delayLabel}</span>)}
            </div>
          );
        })}
        {total > shown.length && <div style={{ ...rise(frame, fps, 34), fontFamily: MONO, fontSize: 22, letterSpacing: 2, color: MUTED, marginTop: 10 }}>+ {total - shown.length} MORE ON SACHHH.COM</div>}
        <div style={{ ...rise(frame, fps, 38), fontFamily: MONO, fontSize: 17, letterSpacing: 1.5, color: DIM, marginTop: 14 }}>LEANING LABELS ARE SACHHH'S EDITORIAL OPINION</div>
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

const EndScene: React.FC<{ scene: Scene }> = ({ scene }) => {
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
            <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: 48, color: WHITE, letterSpacing: -1 }}>@sachhh.news</div>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 3, color: "rgba(255,255,255,0.85)", marginTop: 4 }}>FOLLOW FOR THE NEXT STORY · SACHHH.COM</div>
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
        <EndScene scene={scene} />
        <Header index={index} count={props.scenes.length} dateLabel={props.dateLabel} endCard />
      </AbsoluteFill>
    );
  }
  const fallbackStamp = {
    type: "stamp",
    text: String(v.label || scene.highlight?.[0] || scene.source || "KEY FACT").toUpperCase().slice(0, 24),
    sub: scene.source || "",
  };
  const body = v.type === "map" ? <MapVisual v={v} shapes={maps?.[String(index)] ?? null} />
    : v.type === "stat" ? <StatVisual v={v} />
    : v.type === "quote" ? <QuoteVisual v={v} hl={scene.highlight} />
    : v.type === "claim" ? <ClaimVisual v={v} />
    : v.type === "list" ? <ListVisual v={v} />
    : v.type === "photo" ? (props.photo ? <PhotoVisual v={v} photo={props.photo} /> : <StampVisual v={fallbackStamp} />)
    : v.type === "headlines" ? <HeadlinesVisual v={v} />
    : v.type === "outlets" ? <OutletsVisual outlets={props.outlets} total={props.totalOutlets} />
    : <StampVisual v={v} />;

  return (
    <AbsoluteFill style={{ background: useContext(MontageOn) ? "transparent" : BG }}>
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
              {i > 0 && <Audio src={staticFile("sfx_whoosh.wav")} volume={0.28} />}
              {accent && <Sequence from={6}><Audio src={staticFile("sfx_hit.wav")} volume={0.42} /></Sequence>}
            </Sequence>
          );
        })}
      </AbsoluteFill>
    </MontageOn.Provider>
  );
};
