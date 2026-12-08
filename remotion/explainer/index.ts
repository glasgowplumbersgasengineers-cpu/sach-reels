import React from "react";
import { Composition, registerRoot } from "remotion";
import { Explainer, ExplainerProps, FPS, totalFrames } from "./Explainer";
import { Cover, CoverProps } from "./Cover";

const defaults: ExplainerProps = {
  scenes: [{ say: "Sample sentence for the explainer reel preview.", highlight: ["explainer"], source: "SAMPLE", visual: { type: "stamp", text: "SAMPLE" }, frames: 90 }],
  dateLabel: "5 Dec 2026", outlets: [], totalOutlets: 0, photo: null, music: null, mapsFile: null,
};

const coverDefaults: CoverProps = {
  headline: "Sample headline for the reel cover",
  topic: "Politics",
  dateLabel: "Sat 5 Dec",
  photo: null,
  outlets: 12,
  names: ["Dawn", "Geo News", "ARY News"],
  coverWord: "EXPLAINED",
  coverStamp: "12 OUTLETS",
  coverSub: "What every major Pakistani outlet reported.",
};

const Root: React.FC = () =>
  React.createElement(React.Fragment, null, React.createElement(Composition, {
    id: "Explainer",
    component: Explainer as unknown as React.FC<Record<string, unknown>>,
    durationInFrames: 90,
    fps: FPS,
    width: 1080,
    height: 1920,
    defaultProps: defaults as unknown as Record<string, unknown>,
    calculateMetadata: ({ props }: { props: Record<string, unknown> }) => ({
      durationInFrames: Math.max(30, totalFrames(props as unknown as ExplainerProps)),
    }),
  }), React.createElement(Composition, {
    id: "Cover",
    component: Cover as unknown as React.FC<Record<string, unknown>>,
    durationInFrames: 1, fps: FPS, width: 1080, height: 1920,
    defaultProps: coverDefaults as unknown as Record<string, unknown>,
  }));

registerRoot(Root);
