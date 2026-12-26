"use client";

import type { PublicEvent, RoomState, StageKaraoke } from "@tan-party/contracts";
import { Megaphone, Music } from "lucide-react";
import { EventLogo } from "@/components/EventLogo";
import { GameStage } from "@/components/game/GameStage";
import { useActiveAnnouncement } from "@/components/live/Announcement";
import { ReactionOverlay, type Floating } from "@/components/live/Reactions";
import { QrCode } from "@/components/QrCode";
import { fill, useI18n } from "@/lib/i18n";
import { prizePhotoUrl } from "@/lib/live";
import { cn } from "@/lib/utils";
import { Confetti } from "./Confetti";
import { DrawAnimation } from "./DrawAnimation";
import { KaraokeScene } from "./KaraokeScene";
import { ScoresScene } from "./ScoresScene";
import { StageBackdropLayer } from "./StageBackdropLayer";
import { StageFrame } from "./StageFrame";
import { StageFxOverlay, type StageFxEvent } from "./StageFxOverlay";
import { VoteScene } from "./VoteScene";
import { WallScene } from "./WallScene";

interface StageCanvasProps {
  event: PublicEvent;
  state: RoomState;
  isDrawing: boolean;
  /** How many winners of the running draw may be shown. */
  revealed: number;
  checkedIn: number;
  joinUrl: string;
  /** Names that spin past during the draw. */
  names: string[];
  reactions?: Floating[];
  /** Given only by the projector, which is the one screen that plays karaoke video. */
  onSongEnded?: (songId: string) => void;
  /** Short-lived visual FX bursts triggered live by the MC. */
  fxEvents?: StageFxEvent[];
  /** True only on the live projector screen (so MC previews don't load duplicate YouTube iframes). */
  isProjector?: boolean;
}

/** Every size is in cqw, so the projector and the MC's small monitor show the same picture. */
export function StageCanvas(props: StageCanvasProps) {
  const { t, loc } = useI18n();
  const { event, state, joinUrl, fxEvents = [], isProjector = false } = props;
  const frame = { event, joinUrl };
  const announcement = useActiveAnnouncement(state.announcement);
  return (
    <div
      data-theme={event.theme}
      className="live on-dark @container relative flex aspect-video w-full flex-col overflow-hidden bg-stage text-paper"
    >
      <StageBackdropLayer
        eventId={event.id}
        backdrop={state.backdrop}
        scene={state.scene}
        karaoke={state.karaoke}
        isProjector={isProjector}
      />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {announcement ? (
          <div
            role="status"
            className="mx-[3cqw] mt-[1.5cqw] flex shrink-0 items-center gap-[1.4cqw] rounded-full bg-accent px-[2.4cqw] py-[0.8cqw] text-[2.2cqw] font-bold text-carbon"
          >
            <Megaphone className="size-[2.4cqw] shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 truncate">{announcement.text}</p>
          </div>
        ) : null}
        <div className="min-h-0 flex-1">
          {state.scene === "vote" ? (
            <StageFrame {...frame} title={t.stage.costume} subject={state.vote ? loc(state.vote.name) : t.contest.title}>
              <VoteScene event={event} vote={state.vote} />
            </StageFrame>
          ) : state.scene === "karaoke" ? (
            <KaraokeScene event={event} karaoke={state.karaoke} joinUrl={joinUrl} onSongEnded={props.onSongEnded} />
          ) : state.scene === "wall" ? (
            <StageFrame {...frame} title={t.wall.title} subject={t.wall.invite}>
              <WallScene event={event} hidden={state.wallHidden} />
            </StageFrame>
          ) : state.scene === "scores" ? (
            <StageFrame {...frame} title={t.points.board}>
              <ScoresScene scores={state.scores} />
            </StageFrame>
          ) : state.scene === "game" && state.game ? (
            <StageFrame {...frame} title={t.stage[state.game.kind]}>
              <GameStage key={state.game.id} game={state.game} />
            </StageFrame>
          ) : state.scene === "draw" ? (
            <StageFrame {...frame} title={t.stage.luckyDraw} subject={state.prize ? loc(state.prize.name) : undefined}>
              <Draw {...props} />
            </StageFrame>
          ) : (
            <Welcome {...props} />
          )}
        </div>
        {state.scene === "karaoke" ? null : <Ticker karaoke={state.karaoke} />}
        {props.reactions ? <ReactionOverlay floating={props.reactions} /> : null}
      </div>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 z-20 bg-stage transition-opacity duration-200",
          state.blackout ? "opacity-95" : "opacity-0"
        )}
      />
      <StageFxOverlay effects={fxEvents} />
    </div>
  );
}

/** Keeps the singers of the next songs ready while something else is on stage. */
function Ticker({ karaoke }: { karaoke: StageKaraoke | null }) {
  const { t } = useI18n();
  const next = karaoke?.next[0];
  if (!karaoke?.now && !next) return null;
  const slots = [
    { label: t.song.nowSinging, song: karaoke.now },
    { label: t.song.next, song: next }
  ];
  return (
    <div className="mx-[3cqw] mb-[1.2cqw] flex shrink-0 items-center gap-[1.6cqw] rounded-full bg-stage-surface px-[2cqw] py-[0.6cqw] text-[1.6cqw] font-bold">
      <Music className="size-[1.8cqw] shrink-0" aria-hidden />
      {slots.map(({ label, song }) =>
        song ? (
          <p key={label} className="min-w-0 flex-1 truncate leading-[1.4]">
            <span className="text-ribbon">{label}</span> {song.title} ({song.singer})
          </p>
        ) : null
      )}
    </div>
  );
}

function Welcome({ event, checkedIn, joinUrl }: StageCanvasProps) {
  const { t, loc } = useI18n();
  return (
    <div className="flex h-full items-center gap-[5cqw] p-[5cqw]">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-[3cqw]">
        <EventLogo event={event} className="max-h-[10cqw] max-w-full object-contain" />
        <h2 className="line-clamp-3 font-display text-[7.5cqw] font-bold leading-[1.25] text-balance">
          {loc(event.name)}
        </h2>
        <p className="rounded-full border-[0.15cqw] border-carbon bg-accent px-[2.4cqw] py-[0.8cqw] text-[2.6cqw] font-bold text-carbon">
          {fill(t.stage.arrived, { n: checkedIn })}
        </p>
      </div>
      <div className="flex w-[32cqw] shrink-0 flex-col items-center gap-[1cqw] rounded-[2cqw] bg-paper p-[1.6cqw] text-carbon">
        <QrCode value={joinUrl} label={t.stage.qrAlt} className="w-full" />
        <p className="text-[2.2cqw] font-bold">{t.stage.scan}</p>
        <p className="pb-[0.8cqw] font-display text-[4.4cqw] leading-none tracking-[0.08em]">{event.code}</p>
      </div>
    </div>
  );
}

function Draw({ event, state, isDrawing, revealed, names }: StageCanvasProps) {
  const { t } = useI18n();
  const { prize, draw } = state;
  if (draw && isDrawing) return <DrawAnimation key={draw.id} draw={draw} names={names} revealed={revealed} />;
  if (draw) return <Winners key={draw.id} eventId={event.id} draw={draw} />;
  return (
    <div className="m-auto flex min-h-0 items-center gap-[4cqw]">
      {prize?.photoId ? (
        <img
          src={prizePhotoUrl(event.id, prize.photoId)}
          alt=""
          className="max-h-[34cqw] max-w-[44cqw] animate-pop rounded-[2cqw] bg-paper object-contain"
        />
      ) : null}
      <p className="text-[6cqw] font-bold">{t.stage.ready}</p>
    </div>
  );
}

function Winners({ eventId, draw }: { eventId: string; draw: NonNullable<RoomState["draw"]> }) {
  const { t } = useI18n();
  const [only] = draw.winners;
  const solo = draw.winners.length === 1 && only;
  return (
    <div role="status" className="m-auto flex w-full flex-col items-center gap-[1.6cqw]">
      <Confetti />
      <p className="text-[2.6cqw] font-bold">{t.stage.congrats}</p>
      {solo && draw.photoId ? (
        <img
          src={prizePhotoUrl(eventId, draw.photoId)}
          alt=""
          className="max-h-[14cqw] max-w-[30cqw] rounded-[1.4cqw] bg-paper object-contain"
        />
      ) : null}
      {solo ? (
        <div className="flex max-w-full animate-pop flex-col items-center rounded-[3cqw] bg-accent px-[5cqw] py-[2.5cqw] text-center text-carbon">
          <p
            className={cn(
              "line-clamp-2 leading-[1.3] font-bold",
              only.name.length > 18 ? "text-[6cqw]" : "text-[9cqw]"
            )}
          >
            {only.name}
          </p>
          <WinnerMeta winner={only} className="text-[2.8cqw]" />
        </div>
      ) : (
        <ol className={cn("grid w-full gap-x-[1.2cqw] gap-y-[0.8cqw]", draw.winners.length > 4 ? "grid-cols-2" : "grid-cols-1")}>
          {draw.winners.map((winner) => (
            <li
              key={winner.id}
              className="flex min-w-0 items-baseline justify-between gap-[1.5cqw] rounded-[1.4cqw] bg-accent px-[2cqw] py-[0.7cqw] odd:-rotate-[0.4deg] even:rotate-[0.4deg] text-carbon"
            >
              <span className="truncate text-[3.1cqw] leading-[1.4] font-bold">{winner.name}</span>
              <WinnerMeta winner={winner} className="shrink-0 text-[1.8cqw]" />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function WinnerMeta({
  winner,
  className
}: {
  winner: { department: string | null; tableNo: string | null };
  className: string;
}) {
  const { t } = useI18n();
  const parts = [winner.department, winner.tableNo && fill(t.guest.table, { n: winner.tableNo })];
  const text = parts.filter(Boolean).join(", ");
  return text ? <span className={cn("font-bold", className)}>{text}</span> : null;
}
