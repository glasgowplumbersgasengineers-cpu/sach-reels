import React from "react";
import { Composition } from "remotion";
import { NewsReel, NewsReelProps } from "./NewsReel";

const FPS = 30;

export const Root: React.FC = () => {
  return (
    <Composition
      id="NewsReel"
      component={NewsReel as React.FC<Record<string, unknown>>}
      durationInFrames={1500}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={
        {
          videoFile: "sample.mp4",
          captions: [],
          headline: "BREAKING: headline goes here",
          source: "SACH",
          musicFile: null,
          durationInSeconds: 50,
        } as unknown as Record<string, unknown>
      }
      calculateMetadata={({ props }) => {
        const p = props as unknown as NewsReelProps;
        return { durationInFrames: Math.max(1, Math.round((p.durationInSeconds || 50) * FPS)) };
      }}
    />
  );
};
