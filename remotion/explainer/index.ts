import React from "react";
import { Composition, registerRoot } from "remotion";
import { Explainer, ExplainerProps, FPS, totalFrames } from "./Explainer";

const defaults: ExplainerProps = {
  scenes: [{ say: "Sample sentence for the explainer reel preview.", highlight: ["explainer"], source: "SAMPLE", visual: { type: "stamp", text: "SAMPLE" }, frames: 90 }],
  dateLabel: "5 Dec 2026", outlets: [], totalOutlets: 0, photo: null, music: null, mapsFile: null,
};

const Root: React.FC = () =>
  React.createElement(Composition, {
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
  });

registerRoot(Root);
