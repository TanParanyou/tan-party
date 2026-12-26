"use client";

import type { BackdropPreset, Scene, StageBackdrop, StageKaraoke } from "@tan-party/contracts";
import { backdropFileUrl } from "@/lib/live";

const YOUTUBE_EMBED = "https://www.youtube-nocookie.com";

export function StagePresetVisual({ preset, count = 16 }: { preset: BackdropPreset; count?: number }) {
  if (preset === "aurora") return <div className="stage-bg-aurora absolute inset-0" />;
  if (preset === "spotlight") {
    return (
      <>
        <div className="stage-bg-spotlight" style={{ left: "8%" }} />
        <div className="stage-bg-spotlight is-second" />
      </>
    );
  }
  if (preset === "grid") return <div className="stage-bg-grid absolute inset-0 opacity-80" />;
  if (preset === "particles") {
    return (
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: count }, (_, i) => {
          const left = (i * 19 + 7) % 95;
          const size = 4 + (i % 4) * 3;
          const duration = 4.5 + (i % 5) * 1.1;
          const delay = -(i * 0.7);
          const bg = i % 3 === 0 ? "var(--accent-primary)" : i % 3 === 1 ? "var(--ribbon)" : "var(--accent-secondary)";
          return (
            <span
              key={i}
              className="absolute bottom-[-5%] rounded-full"
              style={{
                left: `${left}%`,
                width: `${size}px`,
                height: `${size}px`,
                background: bg,
                animation: `stageParticleFloat ${duration}s linear ${delay}s infinite`
              }}
            />
          );
        })}
      </div>
    );
  }
  return null;
}

export function StageBackdropLayer({
  eventId,
  backdrop,
  scene,
  karaoke,
  isProjector
}: {
  eventId: string;
  backdrop: StageBackdrop | null;
  scene: Scene;
  karaoke: StageKaraoke | null;
  isProjector: boolean;
}) {
  if (!backdrop) return null;
  const pausedForKaraoke = backdrop.mode === "youtube" && scene === "karaoke" && Boolean(karaoke?.now);

  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {backdrop.mode === "preset" ? (
          <StagePresetVisual preset={backdrop.preset} />
        ) : backdrop.mode === "image" && backdrop.itemId ? (
          <img src={backdropFileUrl(eventId, backdrop.itemId)} alt="" className="h-full w-full object-cover" />
        ) : backdrop.mode === "video" && backdrop.itemId ? (
          <video
            src={backdropFileUrl(eventId, backdrop.itemId)}
            autoPlay
            muted
            loop
            playsInline
            className="h-full w-full object-cover"
          />
        ) : backdrop.mode === "youtube" && backdrop.videoId ? (
          isProjector && !pausedForKaraoke ? (
            <iframe
              title={backdrop.name || "Stage backdrop"}
              src={`${YOUTUBE_EMBED}/embed/${backdrop.videoId}?autoplay=1&mute=1&loop=1&playlist=${backdrop.videoId}&controls=0&rel=0&playsinline=1`}
              allow="autoplay; encrypted-media"
              className="pointer-events-none h-full w-full scale-[1.12] border-0"
            />
          ) : (
            <img
              src={`https://i.ytimg.com/vi/${backdrop.videoId}/hqdefault.jpg`}
              alt=""
              className={`h-full w-full object-cover ${pausedForKaraoke ? "opacity-20" : "opacity-85"}`}
            />
          )
        ) : null}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-all duration-150"
        style={{
          backgroundColor: `rgb(11 11 11 / ${backdrop.dim / 100})`,
          ...(backdrop.blur > 0 ? { backdropFilter: `blur(${backdrop.blur}px)` } : {})
        }}
      />
    </>
  );
}
