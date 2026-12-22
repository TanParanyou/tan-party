"use client";

import type { PublicEvent } from "@tan-party/contracts";
import { MonitorPlay } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CrewGate } from "@/components/CrewGate";
import { RoomStatus } from "@/components/RoomStatus";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { playSfx, stopAllSfx, unlockAudio } from "@/lib/sfx";
import { useRoom } from "@/lib/use-room";
import { useStageNames } from "@/lib/use-stage-names";

const AUTO_VOLUME = 0.8;

export default function StagePage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "MC", "MODERATOR", "CHECKIN"]}>
      {(event) => <Stage event={event} />}
    </CrewGate>
  );
}

function Stage({ event }: { event: PublicEvent }) {
  const { t } = useI18n();
  const [started, setStarted] = useState(false);
  const names = useStageNames(event.id);
  const room = useRoom(event.id, "stage", (message) => {
    if (message.type === "sfx") playSfx(message.sfxId, message.volume);
    else stopAllSfx();
  });

  // Drumroll while the reel spins, fanfare the moment a name or a place is announced
  const { isDrawing } = room;
  const announced = room.state?.vote?.podium.length ?? 0;
  const previous = useRef({ isDrawing, announced });
  useEffect(() => {
    const before = previous.current;
    previous.current = { isDrawing, announced };
    if (!started) return;
    if (isDrawing && !before.isDrawing) playSfx("drumroll", AUTO_VOLUME);
    if ((!isDrawing && before.isDrawing) || announced > before.announced) {
      playSfx("fanfare", AUTO_VOLUME);
    }
  }, [isDrawing, announced, started]);

  return (
    <main
      data-theme={event.theme}
      className="on-dark flex min-h-dvh items-center justify-center overflow-hidden bg-stage text-paper"
    >
      {/* Largest 16:9 box that fits, so every projector shape shows the whole picture */}
      <div className="w-[min(100vw,calc(100dvh*16/9))]">
        {room.state ? (
          <StageCanvas
            event={event}
            state={room.state}
            isDrawing={room.isDrawing}
            checkedIn={room.stats?.checkedIn ?? 0}
            joinUrl={`${window.location.origin}/e/${event.code}`}
            names={names}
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
