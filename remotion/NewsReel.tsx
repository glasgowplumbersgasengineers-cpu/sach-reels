import React, { useMemo } from "react";
import {
  AbsoluteFill, Video, Audio, staticFile, useCurrentFrame, useVideoConfig,
  interpolate, Easing,
} from "remotion";

export interface Caption { text: string; startTime: number; endTime: number; }
export interface NewsReelProps {
  videoFile: string;            // filename in remotion/public
  captions: Caption[];
  headline: string;
  source: string;               // channel attribution (copyright hygiene)
  musicFile: string | null;     // filename in remotion/public, or null
  durationInSeconds: number;
}

// SACH brand
const ACCENT = "#E11D2A";       // SACH red
const DARK = "rgba(8,12,20,0.82)";

export const NewsReel: React.FC<NewsReelProps> = ({
  videoFile, captions, headline, source, musicFile,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;

  const active = useMemo(
    () => captions.find((c) => t >= c.startTime && t <= c.endTime),
    [captions, t]
  );

  // top headline band slides/fades in over first second
  const intro = interpolate(frame, [0, fps], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const fadeOut = interpolate(frame, [durationInFrames - fps, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "black", opacity: fadeOut }}>
      {/* broadcast clip — already pre-cropped to 1080x1920 by ffmpeg */}
      <AbsoluteFill>
        <Video src={staticFile(videoFile)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>

      {/* top brand bar */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 92,
        background: DARK, display: "flex", alignItems: "center",
        padding: "0 36px", justifyContent: "space-between",
        opacity: intro, transform: `translateY(${(1 - intro) * -20}px)`,
      }}>
        <span style={{ color: "white", fontSize: 44, fontWeight: 900, fontFamily: "Arial, sans-serif", letterSpacing: 2 }}>
          SAC<span style={{ color: ACCENT }}>H</span>
        </span>
        <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 22, fontFamily: "Arial, sans-serif" }}>
          via {source}
        </span>
      </div>

      {/* headline block */}
      <div style={{
        position: "absolute", top: 120, left: 28, right: 28,
        opacity: intro, transform: `translateY(${(1 - intro) * -24}px)`,
      }}>
        <span style={{
          display: "inline-block", background: ACCENT, color: "white",
          fontSize: 24, fontWeight: 800, padding: "6px 16px", borderRadius: 4,
          fontFamily: "Arial, sans-serif", letterSpacing: 3, marginBottom: 14,
        }}>WATCH</span>
        <div style={{
          background: DARK, padding: "20px 24px", borderRadius: 10,
          borderLeft: `8px solid ${ACCENT}`,
        }}>
          <p style={{
            margin: 0, color: "white", fontSize: 54, fontWeight: 800, lineHeight: 1.18,
            fontFamily: "Arial, sans-serif", textShadow: "2px 2px 6px rgba(0,0,0,0.6)",
          }}>{headline}</p>
        </div>
      </div>

      {/* captions */}
      {active && (
        <div style={{
          position: "absolute", bottom: "9%", left: "50%", transform: "translateX(-50%)",
          width: "88%", textAlign: "center", zIndex: 10,
        }}>
          <span style={{
            display: "inline-block", background: "rgba(0,0,0,0.72)", backdropFilter: "blur(4px)",
            color: "#FFD400", fontSize: 38, fontWeight: 800, lineHeight: 1.3,
            padding: "10px 20px", borderRadius: 10, fontFamily: "Arial, sans-serif",
            textShadow: "2px 2px 4px rgba(0,0,0,0.9)",
          }}>{active.text}</span>
        </div>
      )}

      {/* progress bar */}
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 10, background: "rgba(255,255,255,0.2)", zIndex: 20 }}>
        <div style={{ height: "100%", width: `${(frame / durationInFrames) * 100}%`, background: ACCENT }} />
      </div>

      {musicFile && <Audio src={staticFile(musicFile)} volume={0.25} />}
    </AbsoluteFill>
  );
};
