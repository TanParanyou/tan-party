"use client";

import { type PublicEvent, type Scene } from "@tan-party/contracts";
import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { CrewGate } from "@/components/CrewGate";
import { GamePanel } from "@/components/game/GamePanel";
import { useFloating } from "@/components/live/Reactions";
import { SongPanel } from "@/components/live/SongQueue";
import { WallPanel } from "@/components/live/Wall";
import { DrawPanel } from "@/components/mc/DrawPanel";
import { NextBar } from "@/components/mc/NextBar";
import { SCENES } from "@/components/mc/scenes";
import { ShowPanel } from "@/components/mc/ShowPanel";
import { VotePanel } from "@/components/mc/VotePanel";
import { Soundboard } from "@/components/mc/Soundboard";
import { RoomStatus } from "@/components/RoomStatus";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { buttonClass } from "@/components/ui/Button";
import { Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { fill, useI18n } from "@/lib/i18n";
import { useRoom } from "@/lib/use-room";
import { useStageNames } from "@/lib/use-stage-names";
import { useWakeLock } from "@/lib/use-wake-lock";
import { cn } from "@/lib/utils";

const PANELS = ["show", "draw", "vote", "game", "karaoke", "wall"] as const;
type PanelName = (typeof PANELS)[number];
const isPanel = (name: string): name is PanelName => PANELS.some((panel) => panel === name);

export default function McPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "MC"]}>
      {(event, role) => <Console event={event} canManage={role === "ADMIN"} />}
    </CrewGate>
  );
}

function Console({ event, canManage }: { event: PublicEvent; canManage: boolean }) {
  const { t, loc } = useI18n();
  const { floating, add } = useFloating();
  const { status, state, stats, isDrawing, revealed, send } = useRoom(event.id, "console", undefined, add);
  const names = useStageNames(event.id);
  const [panel, setPanel] = useState<PanelName>("show");
  useWakeLock();
  const isLive = status === "live";

  // The controls of whatever goes on stage open by themselves. From the run of show only a draw
  // or a vote does that: they need another press, the rest runs on its own.
  const scene = state?.scene;
  const cueId = state?.cueId;
  useEffect(() => {
    if (!scene || !isPanel(scene)) return;
    setPanel((now) => (now !== "show" || scene === "draw" || scene === "vote" ? scene : now));
  }, [scene, cueId]);
  const goTo = (next: Scene) => {
    send({ type: "scene_change", scene: next });
    if (isPanel(next)) setPanel(next);
  };

  return (
    <div className="pb-24">
      <AppHeader title={loc(event.name)}>
        {canManage ? (
          <Link href={`/dashboard/${event.id}/monitor`} className={buttonClass()}>
            <LayoutDashboard size={18} aria-hidden />
            {t.admin.backToEvent}
          </Link>
        ) : null}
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
        <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[auto_1fr]">
          <Panel title={t.mc.onStage}>
            <div className="overflow-hidden rounded-[10px]">
              <StageCanvas
                event={event}
                state={state}
                isDrawing={isDrawing}
                revealed={revealed}
                checkedIn={stats?.checkedIn ?? 0}
                joinUrl={`${window.location.origin}/e/${event.code}`}
                names={names}
                reactions={floating}
              />
            </div>
            <div role="group" aria-label={t.mc.scenes} className="grid grid-cols-4 gap-2">
              {SCENES.map(({ scene, Icon }) => (
                <button
                  key={scene}
                  type="button"
                  aria-pressed={state.scene === scene}
                  disabled={!isLive || isDrawing || (scene === "game" && !state.game)}
                  onClick={() => goTo(scene)}
                  className={cn(
                    "relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-card border border-line px-1 text-sm font-bold disabled:opacity-50",
                    state.scene === scene && "border-carbon bg-accent text-on-accent"
                  )}
                >
                  <Icon size={20} aria-hidden />
                  {state.scene === scene ? (
                    <span
                      aria-hidden
                      className="absolute top-2 right-2 size-3 animate-tally rounded-full border border-line bg-ember"
                    />
                  ) : null}
                  {t.scene[scene]}
                </button>
              ))}
            </div>
          </Panel>
          <div className="grid min-w-0 gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="overflow-x-auto">
              <Segmented
                label={t.mc.panel}
                value={panel}
                onChange={setPanel}
                options={PANELS.map((value) => ({ value, label: t.mc[value] }))}
              />
            </div>
            {panel === "show" ? (
              <ShowPanel eventId={event.id} cueId={state.cueId} disabled={!isLive || isDrawing} />
            ) : panel === "draw" ? (
              <DrawPanel eventId={event.id} state={state} isDrawing={isDrawing} isLive={isLive} send={send} />
            ) : panel === "vote" ? (
              <VotePanel eventId={event.id} onStage={state.scene === "vote" ? state.vote : null} isDrawing={isDrawing} />
            ) : panel === "karaoke" ? (
              <SongPanel eventId={event.id} canAdd />
            ) : panel === "wall" ? (
              <WallPanel eventId={event.id} hidden={state.wallHidden} />
            ) : (
              <GamePanel eventId={event.id} game={state.game} isLive={isLive} />
            )}
          </div>
          <Soundboard eventId={event.id} bgmId={state.bgm?.soundId ?? null} isLive={isLive} send={send} />
        </main>
      )}
      {state ? <NextBar eventId={event.id} cueId={state.cueId} disabled={!isLive || isDrawing} /> : null}
    </div>
  );
}
