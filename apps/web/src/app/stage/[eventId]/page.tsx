"use client";

import { sfxIdSchema, soundSchema, type PublicEvent } from "@tan-party/contracts";
import { z } from "zod";
import { MonitorPlay } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CrewGate } from "@/components/CrewGate";
import { RoomStatus } from "@/components/RoomStatus";
import { useFloating } from "@/components/live/Reactions";
import { useSongs } from "@/components/live/SongQueue";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { useStageFx } from "@/components/stage/StageFxOverlay";
import { Button } from "@/components/ui/Button";
import { api, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath, soundUrl } from "@/lib/live";
import { loadClip, playClip, playSfx, setMusic, stopAllSfx, unlockAudio } from "@/lib/sfx";
import { useRoom } from "@/lib/use-room";
import { useStageNames } from "@/lib/use-stage-names";
import { useWakeLock } from "@/lib/use-wake-lock";
import { useStageSounds } from "@/components/stage/useStageSounds";

const soundsSchema = z.array(soundSchema);

export default function StagePage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} permission="stage:view">
      {(event) => <Stage event={event} />}
    </CrewGate>
  );
}

function Stage({ event }: { event: PublicEvent }) {
  const { t } = useI18n();
  const [started, setStarted] = useState(false);
  useWakeLock();
  const names = useStageNames(event.id);
  const { floating, add } = useFloating();
  const { effects, trigger: triggerFx } = useStageFx();
  const room = useRoom(
    event.id,
    "stage",
    (message) => {
      if (message.type === "sfx_stop") return stopAllSfx();
      const builtIn = sfxIdSchema.safeParse(message.sfxId);
      if (builtIn.success) playSfx(builtIn.data, message.volume);
      else playClip(soundUrl(event.id, message.sfxId), message.volume);
    },
    add,
    triggerFx
  );

  const bgm = room.state?.bgm;
  const isSinging = room.state?.scene === "karaoke" && Boolean(room.state.karaoke?.now);
  const bgmUrl = started && bgm && !isSinging ? soundUrl(event.id, bgm.soundId) : null;
  const bgmVolume = bgm?.volume ?? 0;
  useEffect(() => setMusic(bgmUrl, bgmVolume), [bgmUrl, bgmVolume]);
  useEffect(() => () => setMusic(null, 0), []);

  // Decoded before the first press, so an uploaded sound has no delay on the venue network
  const sounds = useApi(`${livePath(event.id)}/sounds`, soundsSchema);
  useEffect(() => {
    if (!started) return;
    for (const sound of sounds.data ?? []) {
      void loadClip(soundUrl(event.id, sound.id)).catch(() => undefined);
    }
  }, [started, sounds.data, event.id]);

  // Loaded for the auto-player, which starts the next song when one ends
  const songs = useSongs(event.id);
  const songEnded = async (songId: string) => {
    const path = `${livePath(event.id)}/songs`;
    const next = songs.data?.find((song) => song.status === "QUEUED");
    // A projector opened by check-in staff may not change the queue; the MC then skips by hand
    await api("PATCH", `${path}/${songId}`, { action: "DONE" }).catch(() => undefined);
    if (next) await api("PATCH", `${path}/${next.id}`, { action: "PLAY" }).catch(() => undefined);
  };

  useStageSounds(room.state, room.isDrawing, room.revealed, started);

  return (
    <main
      data-theme={event.theme}
      className="live on-dark flex min-h-dvh items-center justify-center overflow-hidden bg-stage text-paper"
    >
      {/* Largest 16:9 box that fits, so every projector shape shows the whole picture */}
      <div className="w-[min(100vw,calc(100dvh*16/9))]">
        {room.state ? (
          <StageCanvas
            event={event}
            state={room.state}
            isDrawing={room.isDrawing}
            revealed={room.revealed}
            checkedIn={room.stats?.checkedIn ?? 0}
            joinUrl={`${window.location.origin}/e/${event.code}`}
            names={names}
            reactions={floating}
            fxEvents={effects}
            isProjector={started}
            {...(started ? { onSongEnded: (id: string) => void songEnded(id) } : {})}
          />
        ) : (
          <div className="flex justify-center p-8">
            <RoomStatus status={room.status} />
          </div>
        )}
      </div>
      {started ? null : (
        <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-stage/90 p-6 text-center">
          <Button
            variant="accent"
            autoFocus
            className="min-h-16 px-8 text-xl"
            onClick={() => {
              unlockAudio();
              setStarted(true);
              // Some browsers refuse full screen; the show still works in a window
              document.documentElement.requestFullscreen?.().catch(() => undefined);
            }}
          >
            <MonitorPlay size={24} aria-hidden />
            {t.stage.start}
          </Button>
          <p>{t.stage.startHint}</p>
        </div>
      )}
    </main>
  );
}
