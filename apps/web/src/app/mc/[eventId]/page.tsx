"use client";

import { sceneSchema, type PublicEvent } from "@tan-party/contracts";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { CrewGate } from "@/components/CrewGate";
import { DrawPanel } from "@/components/mc/DrawPanel";
import { VotePanel } from "@/components/mc/VotePanel";
import { Soundboard } from "@/components/mc/Soundboard";
import { RoomStatus } from "@/components/RoomStatus";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { fill, useI18n } from "@/lib/i18n";
import { useRoom } from "@/lib/use-room";
import { useStageNames } from "@/lib/use-stage-names";
import { cn } from "@/lib/utils";

export default function McPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "MC"]}>
      {(event) => <Console event={event} />}
    </CrewGate>
  );
}

function Console({ event }: { event: PublicEvent }) {
  const { t, loc } = useI18n();
  const { status, state, stats, isDrawing, send } = useRoom(event.id, "console");
  const names = useStageNames(event.id);
  const [panel, setPanel] = useState<"draw" | "vote">("draw");
  const isLive = status === "live";

  return (
    <div data-theme={event.theme}>
      <AppHeader title={loc(event.name)}>
        <RoomStatus status={status} />
        {stats ? (
          <span className="text-sm font-bold tabular-nums">
            {fill(t.mc.online, { n: stats.online })}
            <span className="ml-4">{fill(t.mc.checkedIn, { n: stats.checkedIn, total: stats.total })}</span>
          </span>
        ) : null}
      </AppHeader>
      {status === "denied" ? (
        <p role="alert" className="p-8 text-center">
          {t.common.denied}
        </p>
      ) : !state ? (
        <QueryGate error={null} onRetry={() => undefined} />
      ) : (
        <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="grid min-w-0 gap-6">
            <Panel title={t.mc.onStage}>
              <div className="overflow-hidden rounded-[10px]">
                <StageCanvas
                  event={event}
                  state={state}
                  isDrawing={isDrawing}
                  checkedIn={stats?.checkedIn ?? 0}
                  joinUrl={`${window.location.origin}/e/${event.code}`}
                  names={names}
                />
              </div>
              <div role="group" aria-label={t.mc.scenes} className="grid grid-cols-3 gap-3">
                {sceneSchema.options.map((scene) => (
                  <button
                    key={scene}
                    type="button"
                    aria-pressed={state.scene === scene}
                    disabled={!isLive || isDrawing}
                    onClick={() => send({ type: "scene_change", scene })}
                    className={cn(
                      "min-h-16 rounded-[18px] border border-carbon px-3 font-bold disabled:opacity-50",
                      state.scene === scene && "bg-carbon text-paper"
                    )}
                  >
                    {t.mc[scene]}
                  </button>
                ))}
              </div>
            </Panel>
            <Soundboard isLive={isLive} send={send} />
          </div>
          <div className="grid min-w-0 gap-4">
            <Segmented
              label={t.mc.panel}
              value={panel}
              onChange={setPanel}
              options={(["draw", "vote"] as const).map((value) => ({ value, label: t.mc[value] }))}
            />
            {panel === "draw" ? (
              <DrawPanel eventId={event.id} state={state} isDrawing={isDrawing} isLive={isLive} send={send} />
            ) : (
              <VotePanel eventId={event.id} onStage={state.scene === "vote" ? state.vote : null} isDrawing={isDrawing} />
            )}
          </div>
        </main>
      )}
    </div>
  );
}
