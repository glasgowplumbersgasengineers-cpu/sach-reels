import React from "react";
import { Composition, registerRoot } from "remotion";
import { StoryReel, StoryReelProps, FPS, DURATION, totalFrames } from "./StoryReel";

const defaults: StoryReelProps = {
  headline: "Sample headline about a Pakistani news story goes here",
  topic: "Economy",
  dateLabel: "5 Nov 2026",
  outlets: [
    { name: "Dawn", leaning: "anti-establishment", delayLabel: "First" },
    { name: "Geo News", leaning: "government", delayLabel: "+40m" },
  ],
  totalOutlets: 2,
  factCheck: null,
  musicFile: null,
};

const Root: React.FC = () =>
  React.createElement(Composition, {
    id: "StoryReel",
    component: StoryReel as unknown as React.FC<Record<string, unknown>>,
    durationInFrames: DURATION,
    fps: FPS,
    width: 1080,
    height: 1920,
    defaultProps: defaults as unknown as Record<string, unknown>,
    calculateMetadata: ({ props }: { props: Record<string, unknown> }) => ({
      durationInFrames: totalFrames(props as unknown as StoryReelProps) || DURATION,
    }),
  });

registerRoot(Root);
