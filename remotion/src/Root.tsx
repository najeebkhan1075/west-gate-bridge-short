import React from "react";
import { Composition } from "remotion";
import { WestGateShort, WESTGATE_FRAMES } from "./videos/westgate/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="WestGateShort" component={WestGateShort} durationInFrames={WESTGATE_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
