import { useEffect, useState } from "react";

import type { ZoneRect } from "@/utils/mediaZone";

import FadeImage from "@/components/FadeImage";
import { useHarmonyMedia } from "@/hooks/useHarmonyMedia";
import { pxa, pxha } from "@/utils/px";

interface MediaPreviewProps {
  // A mediaReference param value, as is.
  media: Array<number | string> | number | string | undefined;
  // Where the player zone is, in design px: the same rect goes to createCustomZone via zonePercent().
  rect: ZoneRect;
  // How long each image stays. Default: 8 s.
  imageSeconds?: number;
}

// Stands in for a player media zone in the Harmony editor preview, where the zone stays empty:
// plays the media of the param in a loop, images cross-faded, videos to their end, one after
// another. Renders nothing on a player and on the dev server. Place it inside
// AspectRatioContainer: the rect is relative to the template, and the editor preview is always
// landscape, so a portrait template must not take the full width.
export default function MediaPreview({ media, rect, imageSeconds = 8 }: MediaPreviewProps) {
  const items = useHarmonyMedia(media);
  // Counts up for ever: the item is step % length, and a new step remounts a video, so a
  // single video replays too.
  const [step, setStep] = useState(0);
  // The step whose video failed to load or play: it is skipped after imageSeconds, like an image
  // (not at once, so a list where everything fails does not spin through requests).
  const [failedStep, setFailedStep] = useState(-1);
  const item = items.length > 0 ? items[step % items.length] : undefined;
  const next = () => setStep((s) => s + 1);

  useEffect(() => {
    if (!item || (item.kind !== "image" && failedStep !== step)) return;
    const timer = setTimeout(() => setStep((s) => s + 1), imageSeconds * 1000);
    return () => clearTimeout(timer);
  }, [item, step, failedStep, imageSeconds]);

  if (!item) return null;
  const fill = { width: "100%", height: "100%" };
  return (
    <div
      style={{
        position: "absolute",
        left: pxa(rect.left),
        top: pxha(rect.top),
        width: pxa(rect.width),
        height: pxha(rect.height),
        overflow: "hidden",
      }}
    >
      {item.kind === "image" ? (
        <FadeImage src={item.url} style={fill} />
      ) : (
        <video
          key={step}
          src={item.url}
          muted
          playsInline
          style={{ ...fill, objectFit: "cover", display: "block" }}
          onEnded={next}
          onError={() => {
            console.warn(`MediaPreview: failed to load ${item.url}`);
            setFailedStep(step);
          }}
          ref={(el) => {
            el?.play().catch((err) => {
              console.warn(`MediaPreview: ${item.url} did not play:`, err);
              setFailedStep(step);
            });
          }}
        />
      )}
    </div>
  );
}
