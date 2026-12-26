"use client";

import type { PublicEvent, StageKaraoke } from "@tan-party/contracts";
import { ExternalLink, Music } from "lucide-react";
import { useEffect, useRef } from "react";
import { QrCode } from "@/components/QrCode";
import { useI18n } from "@/lib/i18n";

const YOUTUBE = "https://www.youtube-nocookie.com";

/** The YouTube player reports playback through messages once we say we are listening. */
function Player({ videoId, title, onEnded }: { videoId: string; title: string; onEnded: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ended = useRef(onEnded);
  ended.current = onEnded;
  useEffect(() => {
    let done = false;
    const onMessage = (event: MessageEvent) => {
      if (done || event.origin !== YOUTUBE || event.source !== frame.current?.contentWindow) return;
      // 0 is YouTube's "ended"
      if (/"(playerState|info)":0[,}]/.test(String(event.data))) {
        done = true;
        ended.current();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [videoId]);
  return (
    <iframe
      ref={frame}
      title={title}
      src={`${YOUTUBE}/embed/${videoId}?autoplay=1&enablejsapi=1&rel=0`}
      allow="autoplay; encrypted-media; fullscreen"
      onLoad={() =>
        frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), YOUTUBE)
      }
      className="h-full w-full"
    />
  );
}

export function KaraokeScene({
  event,
  karaoke,
  joinUrl,
  onSongEnded
}: {
  event: PublicEvent;
  karaoke: StageKaraoke | null;
  joinUrl: string;
  /** Only the projector plays video; previews leave this out and show a still. */
  onSongEnded?: ((songId: string) => void) | undefined;
}) {
  const { t } = useI18n();
  const now = karaoke?.now;
  return (
    <div className="flex h-full gap-[2cqw] p-[2cqw]">
      <div className="flex min-w-0 flex-1 flex-col gap-[1cqw]">
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-[1.4cqw] bg-stage-surface">
          {!now ? (
            <div className="flex h-full flex-col items-center justify-center gap-[1.5cqw]">
              <Music className="size-[8cqw]" aria-hidden />
              <p className="text-[3cqw] font-bold">{t.song.stageIdle}</p>
            </div>
          ) : onSongEnded ? (
            <Player key={now.songId} videoId={now.videoId} title={now.title} onEnded={() => onSongEnded(now.songId)} />
          ) : (
            <img src={`https://i.ytimg.com/vi/${now.videoId}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-60" />
          )}
        </div>
        {now ? (
          <div className="flex shrink-0 items-center justify-between gap-[1cqw]">
            <div className="min-w-0">
              <p className="truncate text-[2.4cqw] leading-[1.4] font-bold">{now.title}</p>
              <p className="truncate text-[1.8cqw] leading-[1.4] text-ribbon">
                {[t.song.nowSinging, now.singer, now.duet ? t.song.duetTag : ""].filter(Boolean).join(" ")}
              </p>
            </div>
            {onSongEnded ? (
              <a
                href={`https://www.youtube.com/watch?v=${now.videoId}`}
                target="_blank"
                rel="noreferrer"
                aria-label={t.song.openYouTube}
                className="flex size-11 shrink-0 items-center justify-center rounded-full border border-paper"
              >
                <ExternalLink size={18} aria-hidden />
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
      <aside className="flex w-[24cqw] shrink-0 flex-col gap-[1cqw]">
        <h2 className="font-display text-[2.8cqw] leading-none text-ribbon">{t.song.upNext}</h2>
        <ol className="flex min-h-0 flex-1 flex-col gap-[0.8cqw] overflow-hidden">
          {karaoke?.next.length ? (
            karaoke.next.map((song) => (
              <li key={song.songId} className="rounded-[1cqw] bg-paper px-[1.2cqw] py-[0.6cqw] text-carbon">
                <p className="truncate text-[1.7cqw] leading-[1.4] font-bold">{song.title}</p>
                <p className="truncate text-[1.4cqw] leading-[1.4]">{song.singer}</p>
              </li>
            ))
          ) : (
            <li className="rounded-[1cqw] border border-paper/20 px-[1.2cqw] py-[1cqw] text-[1.4cqw] text-paper/60">
              {t.song.empty}
            </li>
          )}
        </ol>
        <div className="shrink-0 rounded-[1.2cqw] bg-paper p-[1cqw] text-center text-carbon">
          <QrCode value={joinUrl} label={t.stage.qrAlt} className="mx-auto w-[16cqw]" />
          <p className="mt-[0.4cqw] font-display text-[2.2cqw] leading-none">{event.code}</p>
        </div>
      </aside>
    </div>
  );
}
