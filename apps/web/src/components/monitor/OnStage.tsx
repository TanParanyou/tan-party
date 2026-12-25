"use client";

import type { GameCommand, RoomState, SongAction } from "@tan-party/contracts";
import { MonitorPlay, SkipForward } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useEvent } from "@/components/admin/EventContext";
import { SCENES } from "@/components/mc/scenes";
import { StageCanvas } from "@/components/stage/StageCanvas";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { useStageNames } from "@/lib/use-stage-names";
import { cn } from "@/lib/utils";

/** The real picture of the big screen, the scene switch, and what can be done about the current scene. */
export function OnStage({ state, pendingPosts }: { state: RoomState; pendingPosts: number }) {
  const { t } = useI18n();
  const { event, room } = useEvent();
  const names = useStageNames(event.id);
  const isLocked = room.status !== "live" || room.isDrawing;
  return (
    <Panel
      title={t.admin.onStage}
      action={
        <Link href={`/stage/${event.id}`} target="_blank" className={buttonClass("quiet")}>
          <MonitorPlay size={18} aria-hidden />
          {t.admin.openFull}
        </Link>
      }
    >
      <div className="overflow-hidden rounded-lg border border-line-strong">
        <StageCanvas
          event={event}
          state={state}
          isDrawing={room.isDrawing}
          revealed={room.revealed}
          checkedIn={room.stats?.checkedIn ?? 0}
          joinUrl={`${window.location.origin}/e/${event.code}`}
          names={names}
        />
      </div>
      <div role="group" aria-label={t.admin.changeScene} className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {SCENES.map(({ scene, Icon }) => (
          <button
            key={scene}
            type="button"
            aria-pressed={state.scene === scene}
            disabled={isLocked || (scene === "game" && !state.game)}
            onClick={() => room.send({ type: "scene_change", scene })}
            className={cn(
              "flex min-h-15 flex-col items-center justify-center gap-1 rounded-card border border-line px-0.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50",
              state.scene === scene ? "border-carbon bg-carbon text-paper" : "not-disabled:hover:bg-mist"
            )}
          >
            <Icon size={18} aria-hidden />
            {t.scene[scene]}
          </button>
        ))}
      </div>
      <SceneDetails state={state} pendingPosts={pendingPosts} />
    </Panel>
  );
}

function SceneDetails({ state, pendingPosts }: { state: RoomState; pendingPosts: number }) {
  const { t, loc } = useI18n();
  const { event, room } = useEvent();
  const missing = (room.stats?.total ?? 0) - (room.stats?.checkedIn ?? 0);
  const toConsole = (
    <Link href={`/mc/${event.id}`} className={buttonClass()}>
      {t.admin.openInConsole}
    </Link>
  );
  switch (state.scene) {
    case "welcome":
      return <Detail title={t.admin.now_welcome} hint={fill(t.admin.notHereYet, { n: Math.max(0, missing) })} />;
    case "draw":
      return (
        <Detail
          title={room.isDrawing ? t.admin.drawing : state.prize ? loc(state.prize.name) : t.admin.now_draw}
          hint={t.admin.drawInConsole}
        >
          {toConsole}
        </Detail>
      );
    case "vote":
      return (
        <Detail
          title={state.vote ? `${loc(state.vote.name)}, ${t.vote[state.vote.status]}` : t.contest.title}
          hint={t.admin.voteInConsole}
        >
          {toConsole}
        </Detail>
      );
    case "game":
      return <GameDetails game={state.game} />;
    case "karaoke":
      return <SongDetails karaoke={state.karaoke} />;
    case "wall":
      return (
        <Detail
          title={state.wallHidden ? t.admin.wallHidden : t.admin.wallShown}
          hint={fill(t.admin.wallWaiting, { n: pendingPosts })}
        />
      );
    case "scores":
      return <Detail title={t.admin.now_scores} hint={t.admin.scoresHint} />;
  }
}

function Detail({ title, hint, error, children }: { title: string; hint: string; error?: Error | null; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold break-words">{title}</p>
        <p className="text-ink-muted">{hint}</p>
        <ErrorText error={error} />
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function GameDetails({ game }: { game: RoomState["game"] }) {
  const { t } = useI18n();
  const { event, room } = useEvent();
  const [isEnding, setIsEnding] = useState(false);
  const run = useAction(async (command: GameCommand) => {
    await api("POST", `${livePath(event.id)}/game`, command);
    setIsEnding(false);
  });
  if (!game) return null;
  const hint =
    game.kind === "quiz"
      ? fill(t.admin.answered, { n: game.answered, total: room.stats?.online ?? 0 })
      : game.kind === "race"
        ? fill(t.admin.players, { n: game.players })
        : game.kind === "bingo"
          ? fill(t.admin.bingoDrawn, { n: game.drawn.length })
          : fill(t.admin.pollVotes, { n: game.counts.reduce((sum, n) => sum + n, 0) });
  const busy = run.isPending || room.status !== "live";
  return (
    <>
      <Detail
        title={"question" in game ? `${t.game[game.kind]}: ${game.question}` : t.game[game.kind]}
        hint={hint}
        error={isEnding ? null : run.error}
      >
        {game.kind !== "bingo" && game.phase === "open" ? (
          <Button disabled={busy} onClick={() => run.mutate({ action: "close" })}>
            {game.kind === "quiz" ? t.game.reveal : t.game.stop}
          </Button>
        ) : null}
        {game.kind === "bingo" ? (
          <Button disabled={busy || game.drawn.length >= 75} onClick={() => run.mutate({ action: "draw_number" })}>
            {t.game.drawNumber}
          </Button>
        ) : null}
        {game.kind === "quiz" && game.phase === "reveal" ? (
          <Button disabled={busy} onClick={() => run.mutate({ action: "board" })}>
            {t.game.leaderboard}
          </Button>
        ) : null}
        <Button disabled={busy} onClick={() => setIsEnding(true)}>
          {t.admin.endGame}
        </Button>
      </Detail>
      {isEnding ? (
        <ConfirmDialog
          title={t.admin.endGameTitle}
          body={t.admin.endGameBody}
          confirmLabel={t.admin.endGame}
          isLoading={run.isPending}
          error={run.error}
          onConfirm={() => run.mutate({ action: "end" })}
          onClose={() => setIsEnding(false)}
        />
      ) : null}
    </>
  );
}

function SongDetails({ karaoke }: { karaoke: RoomState["karaoke"] }) {
  const { t } = useI18n();
  const { event } = useEvent();
  const path = `${livePath(event.id)}/songs`;
  const update = useAction(({ id, action }: { id: string; action: SongAction }) => api("PATCH", `${path}/${id}`, { action }), [path]);
  const next = karaoke?.next[0];
  const now = karaoke?.now;
  return (
    <Detail
      title={now ? `${now.title}, ${fill(t.admin.sungBy, { name: now.singer })}` : t.admin.nobodySings}
      hint={next ? fill(t.admin.nextIs, { title: next.title, name: next.singer }) : t.admin.queueEmpty}
      error={update.error}
    >
      {next ? (
        <Button isLoading={update.isPending} onClick={() => update.mutate({ id: next.songId, action: "PLAY" })}>
          {update.isPending ? null : <SkipForward size={18} aria-hidden />}
          {t.admin.nextSong}
        </Button>
      ) : null}
    </Detail>
  );
}
