import React from "react";
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadNastaliq } from "@remotion/google-fonts/NotoNastaliqUrdu";

const { fontFamily: INTER } = loadInter("normal", { weights: ["500", "700", "800"], subsets: ["latin"] });
const { fontFamily: URDU } = loadNastaliq("normal", { weights: ["700"] });

export type Leaning = "government" | "opposition" | "establishment" | "anti-establishment" | "independent" | "partisan" | "unknown";

export interface StoryReelProps {
  headline: string;
  /** AI summary / key points bullet text — shown below the headline. */
  summaryText?: string | null;
  topic: string;
  dateLabel: string;
  outlets: { name: string; leaning: Leaning; delayLabel: string | null; outletHeadline?: string | null }[];
  totalOutlets: number;
  factCheck: { publisher: string; rating: string | null } | null;
  musicFile: string | null;
  // Real news photo from the story / article link (local file in public/).
  photo?: string | null;
  // Optional narration: per-scene audio files and scene lengths (frames).
  voice?: Partial<Record<SceneKey, string>>;
  sceneFrames?: Partial<Record<SceneKey, number>>;
}

export type SceneKey = "hook" | "head" | "who" | "fc" | "cta";
const DEFAULT_FRAMES: Record<SceneKey, number> = { hook: 75, head: 195, who: 180, fc: 120, cta: 150 };

export function sceneLengths(p: StoryReelProps): Record<SceneKey, number> {
  const f = { ...DEFAULT_FRAMES, ...(p.sceneFrames ?? {}) };
  if (!p.factCheck) f.fc = 0;
  return f;
}

export function totalFrames(p: StoryReelProps): number {
  const f = sceneLengths(p);
  return f.hook + f.head + f.who + f.fc + f.cta;
}

export const FPS = 30;
export const DURATION = 20 * FPS;

const BG = "#07130f";
const GREEN = "#1f9d63";
const TEXT = "#f4f7f5";
const MUTED = "rgba(244,247,245,0.62)";

const LEANING: Record<Leaning, { label: string; color: string }> = {
  government: { label: "Pro-Government", color: "#3b6fd8" },
  opposition: { label: "Pro-Opposition", color: "#e0703a" },
  establishment: { label: "Pro-Establishment", color: "#8a9a3d" },
  "anti-establishment": { label: "Critical of Establishment", color: "#b5651d" },
  independent: { label: "Independent", color: "#1f9d8a" },
  partisan: { label: "Partisan", color: "#8b5cc0" },
  unknown: { label: "Unrated", color: "#5b6570" },
};

const fadeUp = (frame: number, start: number, fps: number) => {
  const s = spring({ frame: frame - start, fps, config: { damping: 18, stiffness: 120 } });
  return { opacity: s, transform: `translateY(${(1 - s) * 40}px)` };
};

const Background: React.FC<{ photo?: string | null }> = ({ photo }) => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 1200], [0, 120], { extrapolateRight: "clamp" });
  const zoom = interpolate(frame, [0, 900], [1.0, 1.12], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: BG }}>
      {photo && (
        <AbsoluteFill style={{ overflow: "hidden" }}>
          <Img src={staticFile(photo)} style={{
            width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})`, opacity: 0.3, filter: "blur(4px) saturate(0.85)",
          }} />
          <AbsoluteFill style={{
            background: "linear-gradient(180deg, rgba(7,19,15,0.55) 0%, rgba(7,19,15,0.35) 35%, rgba(7,19,15,0.88) 75%, rgba(7,19,15,0.97) 100%)",
          }} />
        </AbsoluteFill>
      )}
      <div style={{
        position: "absolute", width: 1400, height: 1400, borderRadius: 700, left: -500, top: -300 + drift,
        background: "radial-gradient(circle, rgba(31,157,99,0.22) 0%, rgba(31,157,99,0) 65%)",
      }} />
      <div style={{
        position: "absolute", width: 1200, height: 1200, borderRadius: 600, right: -500, bottom: -200 - drift,
        background: "radial-gradient(circle, rgba(59,111,216,0.14) 0%, rgba(59,111,216,0) 65%)",
      }} />
    </AbsoluteFill>
  );
};

const Brand: React.FC = () => (
  <div style={{ position: "absolute", top: 120, left: 90, display: "flex", alignItems: "center", gap: 18 }}>
    <span style={{ fontFamily: URDU, fontSize: 64, color: TEXT, lineHeight: 1.6 }}>سچ</span>
    <span style={{ fontFamily: INTER, fontWeight: 700, fontSize: 30, color: MUTED, letterSpacing: 6 }}>SACHHH</span>
  </div>
);

const Hook: React.FC<{ props: StoryReelProps }> = ({ props }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lines = props.totalOutlets > 1
    ? [`${props.totalOutlets} outlets`, "covered this story.", "Who said what?"]
    : [`Reported by`, `${props.outlets[0]?.name ?? "one outlet"}.`, "What do we know?"];
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 90px" }}>
      {lines.map((l, i) => (
        <div key={i} style={{
          ...fadeUp(frame, i * 9, fps), fontFamily: INTER, fontWeight: 800,
          fontSize: i === 2 ? 78 : 104, lineHeight: 1.08, color: i === 2 ? GREEN : TEXT, marginBottom: 12,
        }}>{l}</div>
      ))}
    </AbsoluteFill>
  );
};

const Headline: React.FC<{ props: StoryReelProps }> = ({ props }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = props.headline.split(/\s+/);
  const size = props.headline.length > 90 ? 64 : props.headline.length > 60 ? 74 : 86;
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 90px" }}>
      <div style={{ ...fadeUp(frame, 0, fps), display: "flex", gap: 16, marginBottom: 40 }}>
        <span style={{
          fontFamily: INTER, fontWeight: 700, fontSize: 30, letterSpacing: 4, color: GREEN,
          border: `2px solid ${GREEN}`, borderRadius: 12, padding: "8px 20px",
        }}>{props.topic.toUpperCase()}</span>
        <span style={{ fontFamily: INTER, fontWeight: 500, fontSize: 30, color: MUTED, padding: "10px 0" }}>{props.dateLabel}</span>
      </div>
      <div style={{ fontFamily: INTER, fontWeight: 800, fontSize: size, lineHeight: 1.14, color: TEXT }}>
        {words.map((w, i) => {
          const o = interpolate(frame, [8 + i * 2.2, 18 + i * 2.2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return <span key={i} style={{ opacity: o }}>{w} </span>;
        })}
      </div>
      {props.summaryText ? (
        <div style={{ ...fadeUp(frame, 44, fps), marginTop: 32, fontFamily: INTER, fontWeight: 500, fontSize: 30, color: MUTED, lineHeight: 1.55 }}>
          {props.summaryText.slice(0, 200)}
        </div>
      ) : (
        <div style={{ ...fadeUp(frame, 40, fps), marginTop: 44, fontFamily: INTER, fontWeight: 500, fontSize: 32, color: MUTED }}>
          Headline as reported by {props.totalOutlets > 1 ? "Pakistani media" : props.outlets[0]?.name}
        </div>
      )}
    </AbsoluteFill>
  );
};

const WhoReported: React.FC<{ props: StoryReelProps }> = ({ props }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = props.outlets.slice(0, 5);
  const more = props.totalOutlets - shown.length;
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 90px" }}>
      <div style={{ ...fadeUp(frame, 0, fps), fontFamily: INTER, fontWeight: 800, fontSize: 70, color: TEXT, marginBottom: 44 }}>
        Who reported it
      </div>
      {shown.map((o, i) => {
        const lean = LEANING[o.leaning] ?? LEANING.unknown;
        return (
          <div key={o.name} style={{
            ...fadeUp(frame, 10 + i * 8, fps),
            background: "rgba(255,255,255,0.05)", borderRadius: 22, padding: "20px 28px", marginBottom: 16,
            borderLeft: `8px solid ${lean.color}`,
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontFamily: INTER, fontWeight: 700, fontSize: 40, color: TEXT }}>{o.name}</div>
                {o.leaning !== "unknown" && (
                  <div style={{ fontFamily: INTER, fontWeight: 500, fontSize: 24, color: lean.color, marginTop: 2 }}>{lean.label}</div>
                )}
              </div>
              {o.delayLabel && (
                <div style={{
                  fontFamily: INTER, fontWeight: 700, fontSize: 26, color: o.delayLabel === "First" ? BG : MUTED,
                  background: o.delayLabel === "First" ? GREEN : "transparent", borderRadius: 999, padding: "6px 18px", flexShrink: 0,
                }}>{o.delayLabel}</div>
              )}
            </div>
            {o.outletHeadline && (
              <div style={{
                fontFamily: INTER, fontWeight: 500, fontSize: 26, color: "rgba(244,247,245,0.75)",
                marginTop: 10, lineHeight: 1.4, fontStyle: "italic",
              }}>
                "{o.outletHeadline}"
              </div>
            )}
          </div>
        );
      })}
      {more > 0 && (
        <div style={{ ...fadeUp(frame, 10 + shown.length * 8, fps), fontFamily: INTER, fontSize: 32, color: MUTED, marginTop: 8 }}>
          + {more} more on sachhh.com
        </div>
      )}
      <div style={{ ...fadeUp(frame, 60, fps), fontFamily: INTER, fontSize: 26, color: MUTED, marginTop: 30, lineHeight: 1.4 }}>
        Leaning ratings are Sachhh's editorial opinion about each outlet.
      </div>
    </AbsoluteFill>
  );
};

const FactCheckScene: React.FC<{ props: StoryReelProps }> = ({ props }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!props.factCheck) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 90px" }}>
      <div style={{ ...fadeUp(frame, 0, fps), fontFamily: INTER, fontWeight: 800, fontSize: 70, color: "#f0b429", marginBottom: 30 }}>
        Already fact-checked
      </div>
      <div style={{ ...fadeUp(frame, 10, fps), fontFamily: INTER, fontWeight: 700, fontSize: 48, color: TEXT }}>
        by {props.factCheck.publisher}
      </div>
      {props.factCheck.rating && (
        <div style={{ ...fadeUp(frame, 20, fps), fontFamily: INTER, fontWeight: 600, fontSize: 40, color: MUTED, marginTop: 20 }}>
          Their rating: {props.factCheck.rating}
        </div>
      )}
    </AbsoluteFill>
  );
};

const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: "0 90px", textAlign: "center" }}>
      <div style={{ ...fadeUp(frame, 0, fps), fontFamily: URDU, fontSize: 150, color: TEXT, lineHeight: 2.2, marginBottom: 70 }}>سچ</div>
      <div style={{ ...fadeUp(frame, 8, fps), fontFamily: INTER, fontWeight: 800, fontSize: 72, color: TEXT, lineHeight: 1.1 }}>
        See every side.
      </div>
      <div style={{ ...fadeUp(frame, 14, fps), fontFamily: INTER, fontWeight: 600, fontSize: 44, color: MUTED, marginTop: 18 }}>
        Check any WhatsApp forward, free.
      </div>
      <div style={{
        ...fadeUp(frame, 22, fps), marginTop: 56, fontFamily: INTER, fontWeight: 800, fontSize: 58, color: BG,
        background: GREEN, borderRadius: 999, padding: "22px 54px",
      }}>
        sachhh.com/app
      </div>
    </AbsoluteFill>
  );
};

export const StoryReel: React.FC<StoryReelProps> = (props) => {
  const f = sceneLengths(props);
  const total = totalFrames(props);
  const hasVoice = !!props.voice && Object.keys(props.voice).length > 0;
  const musicLevel = hasVoice ? 0.12 : 0.5;
  let t = 0;
  const at = (len: number) => { const from = t; t += len; return { from, durationInFrames: len }; };
  const vo = (key: SceneKey) => props.voice?.[key] ? <Audio src={staticFile(props.voice[key]!)} volume={1} /> : null;
  return (
    <AbsoluteFill>
      <Background photo={props.photo} />
      <Brand />
      <Sequence {...at(f.hook)}><Hook props={props} />{vo("hook")}</Sequence>
      <Sequence {...at(f.head)}><Headline props={props} />{vo("head")}</Sequence>
      <Sequence {...at(f.who)}><WhoReported props={props} />{vo("who")}</Sequence>
      {f.fc > 0 && <Sequence {...at(f.fc)}><FactCheckScene props={props} />{vo("fc")}</Sequence>}
      <Sequence {...at(f.cta)}><Cta />{vo("cta")}</Sequence>
      {props.musicFile && (
        <Audio src={staticFile(props.musicFile)} volume={(fr) =>
          interpolate(fr, [0, 20, total - 30, total], [0, musicLevel, musicLevel, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
      )}
    </AbsoluteFill>
  );
};
