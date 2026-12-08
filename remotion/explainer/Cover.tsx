import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const { fontFamily: INTER } = loadInter("normal", { weights: ["700", "800", "900"], subsets: ["latin"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: URDU } = loadNastaliq("normal", { weights: ["700"] });

const GREEN = "#1a8f58";
const GREEN_DEEP = "#0e5936";
const INK = "#080a09";
const CARD = "#0d1210";
const MINT = "#34d399";
const WHITE = "#ffffff";

export type CoverProps = {
  headline: string;
  topic: string;
  dateLabel: string;
  photo: string | null;
  outlets: number;
  names: string[];
  leanings?: string[];
  coverWord?: string;
  coverStamp?: string;
  coverSub?: string;
};

function biasBuckets(leanings: string[] = []) {
  let gov = 0, ind = 0, opp = 0;
  for (const raw of leanings) {
    const l = String(raw || "").toLowerCase();
    if (l === "government" || l === "establishment") gov++;
    else if (l === "opposition" || l === "anti-establishment" || l === "partisan") opp++;
    else ind++;
  }
  const total = gov + ind + opp || 1;
  return {
    govPct: Math.round((gov / total) * 100),
    indPct: Math.round((ind / total) * 100),
    oppPct: Math.max(0, 100 - Math.round((gov / total) * 100) - Math.round((ind / total) * 100)),
    gov, ind, opp,
  };
}

// Derive a punchy 1-2 word cover hook if the script did not supply one.
function fallbackWord(headline: string, topic: string): string {
  const stop = new Set([
    "the", "a", "an", "in", "on", "at", "to", "for", "of", "and", "or", "by", "with", "from", "as",
    "over", "after", "amid", "says", "said", "will", "new", "pakistan", "pakistani", "reports", "report",
    "urges", "calls", "warns", "seeks", "holds", "tells", "meets", "asks", "backs", "vows", "plans",
  ]);
  const words = headline
    .replace(/['"“”‘’.,:;!?()]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stop.has(w.toLowerCase()));
  if (!words.length) return (topic || "NEWS").toUpperCase();
  const first = words[0].toUpperCase();
  if (first.length >= 7 || words.length === 1) return first.slice(0, 12);
  const second = words[1].toUpperCase();
  return `${first} ${second}`.slice(0, 15);
}

// Trim cleanly at a word boundary so we never cut mid-word.
function trimWords(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.5 ? cut.slice(0, idx) : cut).replace(/[,;:\-–—]+$/, "") + "…";
}

// @makingyoulearn-style 4-element magazine cover in SACH Green & White.
// Instagram crops 9:16 covers to 3:4 on the profile grid (roughly y 240..1680),
// so every visual element sits cleanly inside that safe band.
export const Cover: React.FC<CoverProps> = ({
  headline, topic, dateLabel, photo, outlets, names, leanings, coverWord, coverStamp, coverSub,
}) => {
  const bias = biasBuckets(leanings?.length ? leanings : Array(Math.max(outlets, 1)).fill("independent"));
  const bigWord = (coverWord && coverWord.trim() ? coverWord.trim() : fallbackWord(headline, topic)).toUpperCase();
  const stamp = (coverStamp && coverStamp.trim()
    ? coverStamp.trim()
    : outlets > 1 ? `${outlets} OUTLETS` : dateLabel).toUpperCase();
  const rawSub = coverSub && coverSub.trim() ? coverSub.trim() : headline;
  const repeatsHeadline = !photo && rawSub.toLowerCase().slice(0, 28) === headline.toLowerCase().slice(0, 28);
  const sub = repeatsHeadline
    ? "Every major outlet's angle — no spin."
    : trimWords(rawSub, 68);

  const longestLine = Math.max(...bigWord.split(/\s+/).map((w) => w.length), 4);
  const wordSize = bigWord.includes(" ")
    ? (longestLine > 8 ? 148 : 176)
    : (bigWord.length > 9 ? 140 : bigWord.length > 6 ? 178 : 216);

  const cardHeadlineSize = headline.length > 85 ? 36 : headline.length > 55 ? 42 : 48;

  return (
    <AbsoluteFill style={{
      background: `radial-gradient(ellipse 95% 65% at 50% 42%, ${GREEN} 0%, ${GREEN_DEEP} 100%)`,
    }}>
      {/* Subtle glowing wireframe globe rings for depth, zero grid squares */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: 0.14 }}>
        <circle cx={540} cy={920} r={460} fill="none" stroke={WHITE} strokeWidth={2} />
        <ellipse cx={540} cy={920} rx={240} ry={460} fill="none" stroke={WHITE} strokeWidth={1.5} />
        <ellipse cx={540} cy={920} rx={460} ry={170} fill="none" stroke={WHITE} strokeWidth={1.5} />
        <line x1={80} y1={920} x2={1000} y2={920} stroke={WHITE} strokeWidth={1.2} strokeDasharray="8 10" />
      </svg>

      {/* 1. Top Eyebrow (inside 3:4 safe band) */}
      <div style={{
        position: "absolute", top: 274, left: 64, right: 64,
        display: "flex", justifyContent: "center", alignItems: "center", gap: 14,
      }}>
        <span style={{
          fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: 5,
          color: "rgba(255,255,255,0.9)",
        }}>A SACHHH STORY</span>
        <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 22 }}>·</span>
        <span style={{
          fontFamily: URDU, fontSize: 38, lineHeight: 2.0, color: WHITE, paddingTop: 4,
        }}>سچ</span>
      </div>

      {/* 2. Giant 1-2 Word White Headline behind centerpiece */}
      <div style={{
        position: "absolute", top: 370, left: 40, right: 40,
        display: "flex", justifyContent: "center", textAlign: "center",
      }}>
        <div style={{
          fontFamily: INTER, fontWeight: 900, fontSize: wordSize, lineHeight: 0.92,
          letterSpacing: -6, color: WHITE,
          textShadow: "0 14px 40px rgba(8,10,9,0.28)",
          maxWidth: 1000, wordBreak: "break-word",
        }}>
          {bigWord}
        </div>
      </div>

      {/* 3. Centerpiece Visual overlapping the lower half of the giant word */}
      <div style={{
        position: "absolute", top: 690, left: 0, right: 0,
        display: "flex", justifyContent: "center", alignItems: "center",
      }}>
        {photo ? (
          <div style={{
            width: 560, height: 560, borderRadius: 999, overflow: "hidden",
            border: `8px solid ${INK}`,
            boxShadow: "0 30px 70px rgba(8,10,9,0.55), 0 0 0 3px rgba(255,255,255,0.22)",
            position: "relative",
          }}>
            <Img src={staticFile(photo)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <div style={{
              position: "absolute", inset: 0,
              boxShadow: "inset 0 0 50px rgba(8,10,9,0.45)",
              borderRadius: 999,
            }} />
          </div>
        ) : (
          <div style={{
            width: 820, minHeight: 450, background: CARD,
            borderRadius: 24, padding: "44px 48px 66px",
            border: "3px solid rgba(255,255,255,0.16)",
            boxShadow: "0 34px 80px rgba(8,10,9,0.6)",
            transform: "rotate(-2.2deg)",
            display: "flex", flexDirection: "column", justifyContent: "space-between",
          }}>
            <div>
              <div style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                fontFamily: MONO, fontWeight: 700, fontSize: 20, letterSpacing: 3,
                color: MINT, marginBottom: 22,
              }}>
                <span>{(topic || "PAKISTAN").toUpperCase()}</span>
                <span style={{ color: "rgba(255,255,255,0.5)" }}>{dateLabel.toUpperCase()}</span>
              </div>
              <div style={{
                fontFamily: INTER, fontWeight: 800, fontSize: cardHeadlineSize,
                lineHeight: 1.15, letterSpacing: -1.2, color: WHITE,
              }}>
                {headline}
              </div>
            </div>
            <div style={{ marginTop: 30, paddingTop: 20, borderTop: "2px solid rgba(255,255,255,0.10)" }}>
              {/* Mini Ground News-style Bias Spectrum Bar */}
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontWeight: 700, fontSize: 16, letterSpacing: 2, color: "rgba(255,255,255,0.68)", marginBottom: 10 }}>
                <span>BIAS SPECTRUM</span>
                <span style={{ color: MINT }}>
                  {bias.ind > 0 ? `${bias.indPct}% IND` : ""}
                  {bias.gov > 0 ? `${bias.ind > 0 ? " · " : ""}${bias.govPct}% GOV` : ""}
                  {bias.opp > 0 ? `${(bias.ind > 0 || bias.gov > 0) ? " · " : ""}${bias.oppPct}% OPP` : ""}
                </span>
              </div>
              <div style={{ display: "flex", height: 12, borderRadius: 999, overflow: "hidden", background: "#1a2621", gap: 3 }}>
                {bias.gov > 0 && <div style={{ width: `${bias.govPct}%`, background: "#6ee7b7" }} />}
                {bias.ind > 0 && <div style={{ width: `${bias.indPct}%`, background: GREEN }} />}
                {bias.opp > 0 && <div style={{ width: `${bias.oppPct}%`, background: WHITE }} />}
              </div>
              <div style={{
                marginTop: 14,
                fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: 2,
                color: "rgba(255,255,255,0.58)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>
                {outlets > 1
                  ? `${outlets} OUTLETS · ${names.slice(0, 3).join(" · ").toUpperCase()}`
                  : "SACHHH.COM · VERIFIED REPORTING"}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Tilted Black-with-White-Border Stamp Pill */}
      <div style={{
        position: "absolute", top: 1185, left: 64, right: 64,
        display: "flex", justifyContent: "center",
      }}>
        <div style={{
          transform: "rotate(-3deg)",
          background: INK,
          border: `5px solid ${WHITE}`,
          borderRadius: 12,
          padding: "14px 36px",
          boxShadow: "0 18px 40px rgba(8,10,9,0.55)",
          fontFamily: INTER, fontWeight: 900,
          fontSize: stamp.length > 16 ? 44 : 56,
          letterSpacing: -0.5, color: WHITE, textAlign: "center",
          maxWidth: 900,
        }}>
          {stamp}
        </div>
      </div>

      {/* 5. Short Punchy White Subtitle on Dark Bar */}
      <div style={{
        position: "absolute", top: 1350, left: 84, right: 84,
        display: "flex", justifyContent: "center",
      }}>
        <div style={{
          background: "rgba(8,10,9,0.88)",
          borderRadius: 10,
          padding: "14px 26px",
          fontFamily: INTER, fontWeight: 700, fontSize: 36, lineHeight: 1.22,
          color: WHITE, textAlign: "center",
          boxShadow: "0 12px 28px rgba(8,10,9,0.35)",
        }}>
          {sub}
        </div>
      </div>

      {/* 6. Subtle Bottom Signature inside 3:4 Safe Zone */}
      <div style={{
        position: "absolute", top: 1585, left: 64, right: 64,
        display: "flex", justifyContent: "center", alignItems: "center", gap: 16,
        fontFamily: MONO, fontWeight: 700, fontSize: 21, letterSpacing: 4,
        color: "rgba(255,255,255,0.84)",
      }}>
        <span>@SACHHH.NEWS</span>
        <span style={{ opacity: 0.45 }}>·</span>
        <span>NO OPINIONS. JUST THE NEWS.</span>
      </div>
    </AbsoluteFill>
  );
};
