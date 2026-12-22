"use client";

import type { PublicEvent, RoomState } from "@tan-party/contracts";
import { EventLogo } from "@/components/EventLogo";
import { GameStage } from "@/components/game/GameStage";
import { ReactionOverlay, type Floating } from "@/components/live/Reactions";
import { QrCode } from "@/components/QrCode";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Confetti } from "./Confetti";
import { DrawAnimation } from "./DrawAnimation";
import { KaraokeScene } from "./KaraokeScene";
import { VoteScene } from "./VoteScene";
import { WallScene } from "./WallScene";

interface StageCanvasProps {
  event: PublicEvent;
  state: RoomState;
  isDrawing: boolean;
  checkedIn: number;
  joinUrl: string;
  /** Names that spin past during the draw. */
  names: string[];
  reactions?: Floating[];
  /** Given only by the projector, which is the one screen that plays karaoke video. */
  onSongEnded?: (songId: string) => void;
}

/** Every size is in cqw, so the projector and the MC's small monitor show the same picture. */
export function StageCanvas(props: StageCanvasProps) {
  const { event, state } = props;
  return (
    <div
      data-theme={event.theme}
      className="on-dark @container relative aspect-video w-full overflow-hidden bg-stage text-paper"
    >
      {state.scene === "welcome" ? (
        <Welcome {...props} />
      ) : state.scene === "vote" ? (
        <VoteScene event={event} vote={state.vote} joinUrl={props.joinUrl} />
      ) : state.scene === "karaoke" ? (
        <KaraokeScene event={event} karaoke={state.karaoke} joinUrl={props.joinUrl} onSongEnded={props.onSongEnded} />
      ) : state.scene === "wall" ? (
        <WallScene event={event} hidden={state.wallHidden} joinUrl={props.joinUrl} />
      ) : state.scene === "game" && state.game ? (
        <GameStage key={state.game.id} game={state.game} />
      ) : (
        <Draw {...props} />
      )}
      {props.reactions ? <ReactionOverlay floating={props.reactions} /> : null}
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

function Draw({ event, state, isDrawing, joinUrl, names }: StageCanvasProps) {
  const { t, loc } = useI18n();
  const { prize, draw } = state;
  return (
    <div className="flex h-full flex-col items-center gap-[1.5cqw] px-[4cqw] py-[3cqw]">
      <header className="flex shrink-0 flex-col items-center gap-[0.6cqw] text-center">
        <p className="font-display text-[2.6cqw] leading-none text-ribbon">{t.stage.luckyDraw}</p>
        {prize ? (
          <h2 className="line-clamp-1 text-[4.2cqw] leading-[1.35] font-bold">{loc(prize.name)}</h2>
        ) : null}
      </header>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        {!draw ? (
          <p className="text-[6cqw] font-bold">{t.stage.ready}</p>
        ) : isDrawing ? (
          <DrawAnimation key={draw.id} draw={draw} names={names} />
        ) : (
          <Winners key={draw.id} draw={draw} />
        )}
      </div>
      {draw ? null : (
        <div className="absolute right-[2cqw] bottom-[2cqw] w-[11cqw] rounded-[1cqw] bg-paper p-[0.5cqw]">
          <QrCode value={joinUrl} label={t.stage.qrAlt} className="w-full" />
          <p className="text-center font-display text-[1.7cqw] text-carbon">{event.code}</p>
        </div>
      )}
    </div>
  );
}

function Winners({ draw }: { draw: NonNullable<RoomState["draw"]> }) {
  const { t } = useI18n();
  const [only] = draw.winners;
  const solo = draw.winners.length === 1 && only;
  return (
    <div role="status" className="flex w-full flex-col items-center gap-[2cqw]">
      <Confetti />
      <p className="text-[2.6cqw] font-bold">{t.stage.congrats}</p>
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
        <ol className={cn("grid w-full gap-[1.2cqw]", draw.winners.length > 4 ? "grid-cols-2" : "grid-cols-1")}>
          {draw.winners.map((winner, i) => (
            <li
              key={winner.id}
              style={{ animationDelay: `${i * 120}ms` }}
              className="flex min-w-0 animate-pop items-baseline justify-between gap-[1.5cqw] rounded-[1.4cqw] bg-accent px-[2cqw] py-[0.7cqw] text-carbon"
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
