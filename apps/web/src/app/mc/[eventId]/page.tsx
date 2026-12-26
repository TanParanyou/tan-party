"use client";

import { type EventRole, type PublicEvent, type Reaction, type RoomState, type Scene, type StageFx } from "@tan-party/contracts";
import { Eye, EyeOff, MonitorPlay, VolumeX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { AppHeader } from "@/components/AppHeader";
import { PageHead } from "@/components/admin/PageHead";
import { StaffBar } from "@/components/admin/StaffBar";
import { usePending } from "@/components/admin/usePending";
import { CrewGate } from "@/components/CrewGate";
import { GamePanel } from "@/components/game/GamePanel";
import { AnnouncementButton } from "@/components/live/Announcement";
import { useFloating } from "@/components/live/Reactions";
import { SongPanel } from "@/components/live/SongQueue";
import { WallPanel } from "@/components/live/Wall";
import { BackdropPanel } from "@/components/mc/BackdropPanel";
import { DrawPanel } from "@/components/mc/DrawPanel";
import { LiveFxBar } from "@/components/mc/LiveFxBar";
import { NextBar } from "@/components/mc/NextBar";
import { SCENES } from "@/components/mc/scenes";
import { ShowPanel } from "@/components/mc/ShowPanel";
import { Soundboard } from "@/components/mc/Soundboard";
import { VotePanel } from "@/components/mc/VotePanel";
import { ApprovalQueue } from "@/components/monitor/ApprovalQueue";
import { RoomStatus } from "@/components/RoomStatus";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { useStageFx } from "@/components/stage/StageFxOverlay";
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

const PANELS = ["draw", "vote", "game", "karaoke", "wall", "queue"] as const;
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

/** Keeps high-frequency floating emoji & live FX state isolated from the MC control panels. */
function LiveStagePreview({
  event,
  state,
  isDrawing,
  revealed,
  checkedIn,
  joinUrl,
  names,
  reactionListener,
  fxListener
}: {
  event: PublicEvent;
  state: RoomState;
  isDrawing: boolean;
  revealed: number;
  checkedIn: number;
  joinUrl: string;
  names: string[];
  reactionListener: MutableRefObject<((emoji: Reaction) => void) | null>;
  fxListener: MutableRefObject<((fx: StageFx) => void) | null>;
}) {
  const { floating, add } = useFloating();
  const { effects, trigger } = useStageFx();
  useEffect(() => {
    reactionListener.current = add;
    fxListener.current = trigger;
    return () => {
      reactionListener.current = null;
      fxListener.current = null;
    };
  }, [add, trigger, reactionListener, fxListener]);

  return (
    <StageCanvas
      event={event}
      state={state}
      isDrawing={isDrawing}
      revealed={revealed}
      checkedIn={checkedIn}
      joinUrl={joinUrl}
      names={names}
      reactions={floating}
      fxEvents={effects}
    />
  );
}

function Console({ event, role }: { event: PublicEvent; role: EventRole }) {
  const { t, loc } = useI18n();
  const reactionListener = useRef<((emoji: Reaction) => void) | null>(null);
  const fxListener = useRef<((fx: StageFx) => void) | null>(null);
  const onReaction = useCallback((emoji: Reaction) => reactionListener.current?.(emoji), []);
  const onFx = useCallback((fx: StageFx) => fxListener.current?.(fx), []);
  const { status, state, stats, isDrawing, revealed, send, reconnect } = useRoom(
    event.id,
    "console",
    undefined,
    onReaction,
    onFx
  );
  const names = useStageNames(event.id);
  const pending = usePending(event.id);
  const panic = useAction((hidden: boolean) => api("POST", `${livePath(event.id)}/wall/panic`, { hidden }));
  const [panel, setPanel] = useState<PanelName>("draw");
  const [origin, setOrigin] = useState("");
  useWakeLock();

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const isLive = status === "live";
  const wallWaiting = pending.items.filter((item) => item.kind === "wall").length;
  const songWaiting = pending.items.filter((item) => item.kind === "song").length;
  const totalWaiting = pending.items.length;
  const wallHidden = state?.wallHidden ?? false;

  const scene = state?.scene;
  const cueId = state?.cueId;
  useEffect(() => {
    if (!scene || !isPanel(scene)) return;
    setPanel((now) => (scene === "draw" || scene === "vote" || now === scene ? scene : now));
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
        <QueryGate error={null} onRetry={reconnect} />
      ) : (
        <main className="mx-auto flex max-w-[1680px] flex-col gap-5 px-4 py-6">
          <PageHead title={t.admin.console}>
            <AnnouncementButton announcement={state.announcement} isLive={isLive} send={send} />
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
              variant={wallHidden ? "primary" : "ember"}
              isLoading={panic.isPending}
              onClick={() => panic.mutate(!wallHidden)}
            >
              {panic.isPending ? null : wallHidden ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
              {wallHidden ? t.wall.restore : t.admin.hideWall}
            </Button>
          </PageHead>
          <ErrorText error={panic.error} />

          {/* 3-Column Broadcast Switcher */}
          <div className="grid items-start gap-4 xl:grid-cols-[250px_minmax(0,1.15fr)_minmax(360px,0.9fr)]">
            {/* Column 1: 7-Scene Switcher + Run of Show */}
            <aside className="flex min-w-0 flex-col gap-4">
              <Panel title={t.mc.scenes}>
                <div role="group" aria-label={t.mc.scenes} className="grid grid-cols-2 gap-2">
                  {SCENES.map(({ scene, Icon }) => (
                    <button
                      key={scene}
                      type="button"
                      aria-pressed={state.scene === scene}
                      disabled={!isLive || isDrawing || (scene === "game" && !state.game)}
                      onClick={() => goTo(scene)}
                      className={cn(
                        "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-card border border-line px-2 text-xs font-bold disabled:opacity-50",
                        state.scene === scene ? "border-carbon bg-carbon text-paper" : "not-disabled:hover:bg-mist"
                      )}
                    >
                      <Icon size={18} aria-hidden />
                      {state.scene === scene ? (
                        <span
                          aria-hidden
                          className="absolute top-1.5 right-1.5 size-2 animate-tally rounded-full bg-bad ring-2 ring-paper"
                        />
                      ) : null}
                      <span className="truncate">{t.scene[scene]}</span>
                    </button>
                  ))}
                </div>
              </Panel>
              <ShowPanel eventId={event.id} cueId={state.cueId} disabled={!isLive || isDrawing} />
            </aside>

            {/* Column 2: 16:9 Live Preview + 1-Tap Live FX + Module Control Deck */}
            <section className="flex min-w-0 flex-col gap-4">
              <Panel title={t.mc.onStage}>
                <div className="overflow-hidden rounded-card">
                  <LiveStagePreview
                    event={event}
                    state={state}
                    isDrawing={isDrawing}
                    revealed={revealed}
                    checkedIn={stats?.checkedIn ?? 0}
                    joinUrl={`${origin}/e/${event.code}`}
                    names={names}
                    reactionListener={reactionListener}
                    fxListener={fxListener}
                  />
                </div>
                <LiveFxBar blackout={state.blackout} isLive={isLive} send={send} />
              </Panel>

              <div className="flex min-w-0 flex-col gap-3">
                <div className="overflow-x-auto">
                  <Segmented
                    label={t.mc.panel}
                    value={panel}
                    onChange={setPanel}
                    options={PANELS.map((value) => {
                      const badge =
                        value === "wall"
                          ? wallWaiting
                          : value === "karaoke"
                            ? songWaiting
                            : value === "queue"
                              ? totalWaiting
                              : 0;
                      const label = value === "queue" ? t.mc.queue : t.mc[value];
                      return { value, label: badge > 0 ? `${label} (${badge})` : label };
                    })}
                  />
                </div>
                {panel === "draw" ? (
                  <DrawPanel eventId={event.id} state={state} isDrawing={isDrawing} isLive={isLive} send={send} />
                ) : panel === "vote" ? (
                  <VotePanel eventId={event.id} onStage={state.scene === "vote" ? state.vote : null} isDrawing={isDrawing} />
                ) : panel === "karaoke" ? (
                  <SongPanel eventId={event.id} canAdd />
                ) : panel === "wall" ? (
                  <WallPanel eventId={event.id} hidden={state.wallHidden} hidePanic />
                ) : panel === "queue" ? (
                  <ApprovalQueue pending={pending} />
                ) : (
                  <GamePanel eventId={event.id} game={state.game} isLive={isLive} />
                )}
              </div>
            </section>

            {/* Column 3: Soundboard FIRST, then Backdrop & Video Library */}
            <aside className="flex min-w-0 flex-col gap-4">
              <Soundboard eventId={event.id} bgmId={state.bgm?.soundId ?? null} isLive={isLive} hideStop compact send={send} />
              <BackdropPanel eventId={event.id} backdrop={state.backdrop} isLive={isLive} send={send} />
            </aside>
          </div>
        </main>
      )}
      {state ? <NextBar eventId={event.id} cueId={state.cueId} disabled={!isLive || isDrawing} /> : null}
    </div>
  );
}
