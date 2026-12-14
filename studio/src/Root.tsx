import React from "react";
import { Composition } from "remotion";
import { Explainer, type ExplainerProps } from "./Explainer";
import episodeJson from "./data/currentEpisode.json";
import type { Episode } from "./types";

const episode = episodeJson as unknown as Episode;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Explainer"
      component={Explainer}
      durationInFrames={episode.durationInFrames}
      fps={episode.fps}
      width={episode.width}
      height={episode.height}
      defaultProps={{ episode, debugSafeZones: false } satisfies ExplainerProps}
    />
  </>
);
