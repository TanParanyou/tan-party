"use client";

import { type EventRole, type PublicEvent, type Scene } from "@tan-party/contracts";
import { Eye, EyeOff, MonitorPlay, VolumeX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { PageHead } from "@/components/admin/PageHead";
import { StaffBar } from "@/components/admin/StaffBar";
import { usePending } from "@/components/admin/usePending";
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
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { stopAllSfx } from "@/lib/sfx";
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
    <CrewGate eventId={eventId} permission="stage:control">
      {(event, role) => <Console event={event} role={role} />}
    </CrewGate>
  );
}

function Console({ event, role }: { event: PublicEvent; role: EventRole }) {
  const { t, loc } = useI18n();
  const { floating, add } = useFloating();
  const { status, state, stats, isDrawing, revealed, send } = useRoom(event.id, "console", undefined, add);
  const names = useStageNames(event.id);
  const pending = usePending(event.id);
  const panic = useAction((hidden: boolean) => api("POST", `${livePath(event.id)}/wall/panic`, { hidden }));
  const [panel, setPanel] = useState<PanelName>("show");
  useWakeLock();
  const isLive = status === "live";
  const wallWaiting = pending.items.filter((item) => item.kind === "wall").length;
  const songWaiting = pending.items.filter((item) => item.kind === "song").length;
  const wallHidden = state?.wallHidden ?? false;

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
        <StaffBar event={event} role={role} />
        <RoomStatus status={status} />
        {stats ? (
          <span className="font-mono text-xs font-medium text-ink-muted tabular-nums">
            {fill(t.mc.online, { n: stats.online })}
            <span className="ml-3">{fill(t.mc.checkedIn, { n: stats.checkedIn, total: stats.total })}</span>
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
        <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
          <PageHead title={t.admin.console}>
            <Link href={`/stage/${event.id}`} target="_blank" className={buttonClass("outline")}>
              <MonitorPlay size={18} aria-hidden />
              {t.event.openStage}
            </Link>
            <Button
              disabled={!isLive}
              onClick={() => {
                stopAllSfx();
                if (send({ type: "soundboard_stop" })) toast(t.admin.soundStopped);
              }}
            >
              <VolumeX size={18} aria-hidden />
              {t.admin.stopSound}
            </Button>
            <Button
              variant={wallHidden ? "primary" : "outline"}
              isLoading={panic.isPending}
              onClick={() => panic.mutate(!wallHidden)}
            >
              {panic.isPending ? null : wallHidden ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
              {wallHidden ? t.wall.restore : t.admin.hideWall}
            </Button>
          </PageHead>
          <ErrorText error={panic.error} />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[auto_1fr]">
            <Panel title={t.mc.onStage}>
              <div className="overflow-hidden rounded-card">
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
                    state.scene === scene ? "border-carbon bg-carbon text-paper" : "not-disabled:hover:bg-mist"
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
                options={PANELS.map((value) => {
                  const badge = value === "wall" ? wallWaiting : value === "karaoke" ? songWaiting : 0;
                  return { value, label: badge > 0 ? `${t.mc[value]} (${badge})` : t.mc[value] };
                })}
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
          </div>
        </main>
      )}
      {state ? <NextBar eventId={event.id} cueId={state.cueId} disabled={!isLive || isDrawing} /> : null}
    </div>
  );
}
