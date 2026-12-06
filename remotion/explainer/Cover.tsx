import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const { fontFamily: INTER } = loadInter("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: MONO } = loadMono("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: URDU } = loadNastaliq("normal", { weights: ["700"] });

const BG = "#07130f";
const GREEN = "#1f9d63";
const MINT = "#34d399";
const WHITE = "#f4f7f5";
const MUTED = "#a9bfb3";

export type CoverProps = {
  headline: string; topic: string; dateLabel: string; photo: string | null;
  outlets: number; names: string[];
};

// Reel cover for the profile grid. Instagram shows the middle 3:4 of a 9:16 cover
// on the grid (roughly y 240-1680), so everything that matters sits inside that band.
export const Cover: React.FC<CoverProps> = ({ headline, topic, dateLabel, photo, outlets, names }) => {
  const size = headline.length > 95 ? 66 : headline.length > 70 ? 76 : headline.length > 45 ? 88 : 100;
  return (
    <AbsoluteFill style={{ background: BG }}>
      {photo ? (
        <AbsoluteFill style={{ height: 1240 }}>
          <Img src={staticFile(photo)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,19,15,0.75) 0%, rgba(7,19,15,0.05) 30%, rgba(7,19,15,0.25) 60%, #07130f 100%)" }} />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 50% at 50% 35%, rgba(31,157,99,0.35), rgba(7,19,15,0) 70%), ${BG}` }}>
          {/* grid design: fine lines + a few lit cells, same in every cover so the profile grid looks uniform */}
          <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(52,211,153,0.10) 2px, transparent 2px), linear-gradient(90deg, rgba(52,211,153,0.10) 2px, transparent 2px)", backgroundSize: "135px 135px", backgroundPosition: "0 0" }} />
          {[[1, 3], [5, 2], [6, 5], [2, 6]].map(([c, r], i) => (
            <div key={i} style={{ position: "absolute", left: c * 135 + 2, top: r * 135 + 2, width: 133, height: 133, background: i % 2 ? "rgba(52,211,153,0.14)" : "rgba(31,157,99,0.28)" }} />
          ))}
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,19,15,0.2) 0%, rgba(7,19,15,0) 40%, rgba(7,19,15,0.85) 62%, #07130f 75%)" }} />
          <div style={{ position: "absolute", top: 330, width: "100%", textAlign: "center", fontFamily: URDU, fontSize: 420, lineHeight: 2, color: "rgba(52,211,153,0.16)" }}>سچ</div>
        </AbsoluteFill>
      )}

      {/* brand row */}
      <div style={{ position: "absolute", top: 268, left: 64, right: 64, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, background: "rgba(7,19,15,0.72)", borderRadius: 999, padding: "4px 28px 4px 22px" }}>
          <span style={{ fontFamily: URDU, fontSize: 44, lineHeight: 2.1, color: MINT, paddingTop: 8 }}>سچ</span>
          <span style={{ fontFamily: INTER, fontWeight: 800, fontSize: 36, letterSpacing: 4, color: WHITE }}>SACHHH</span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 3, color: WHITE, background: GREEN, borderRadius: 10, padding: "12px 20px" }}>▶ EXPLAINED</span>
      </div>

      {/* story */}
      <div style={{ position: "absolute", top: 1020, left: 64, right: 64, bottom: 240, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 28, letterSpacing: 4, color: MINT, marginBottom: 22 }}>
          {topic.toUpperCase()} · {dateLabel.toUpperCase()}
        </div>
        <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: size, lineHeight: 1.08, letterSpacing: -2, color: WHITE }}>{headline}</div>
        {outlets > 1 && (
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 34 }}>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 26, letterSpacing: 2, color: BG, background: MINT, borderRadius: 8, padding: "8px 16px", whiteSpace: "nowrap" }}>{outlets} OUTLETS</span>
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: 1.5, color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{names.slice(0, 3).join(" · ").toUpperCase()}</span>
          </div>
        )}
      </div>

      {/* footer */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 210, background: GREEN, display: "flex", alignItems: "center", justifyContent: "center", gap: 24 }}>
        <span style={{ fontFamily: INTER, fontWeight: 800, fontSize: 44, color: WHITE }}>sachhh.com</span>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: 3, color: "rgba(244,247,245,0.85)" }}>EVERY SIDE · NO SPIN</span>
      </div>
    </AbsoluteFill>
  );
};
