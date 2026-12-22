import type { RoomState } from "@tan-party/contracts";
import { useEffect, useRef } from "react";
import { serverNow } from "@/lib/clock";
import { playSfx } from "@/lib/sfx";

const VOLUME = 0.8;

interface Moment {
  isDrawing: boolean;
  revealed: number;
  announced: number;
  gameId: string | null;
  phase: string | null;
  drawn: number;
  bingos: number;
}

/** Plays the sound of each big moment, so the MC only uses the soundboard for jokes. */
export function useStageSounds(state: RoomState | null, isDrawing: boolean, revealed: number, enabled: boolean) {
  const game = state?.game ?? null;
  const now: Moment = {
    isDrawing,
    revealed,
    announced: state?.vote?.podium.length ?? 0,
    gameId: game?.id ?? null,
    phase: game?.phase ?? null,
    drawn: game?.kind === "bingo" ? game.drawn.length : 0,
    bingos: game?.kind === "bingo" ? game.winners.length : 0
  };
  const hasState = state !== null;
  const previous = useRef<Moment | null>(null);
  const key = JSON.stringify(now);
  const latest = useRef({ now, game });
  latest.current = { now, game };

  useEffect(() => {
    const before = previous.current;
    const { now, game } = latest.current;
    if (hasState) previous.current = now;
    // The first picture after opening the page is not a moment
    if (!enabled || !before) return;

    if (now.isDrawing && !before.isDrawing) playSfx("drumroll", VOLUME);
    else if (now.isDrawing && now.revealed > before.revealed) playSfx("popcheer", VOLUME);
    if ((!now.isDrawing && before.isDrawing) || now.announced > before.announced) playSfx("fanfare", VOLUME);

    if (now.gameId !== before.gameId) {
      const isCounting = (game?.kind === "race" || game?.kind === "quiz") && game.startsAt > serverNow();
      if (isCounting) playSfx("countdown", VOLUME);
      return;
    }
    if (now.phase !== before.phase) {
      if (now.phase === "ended" || now.phase === "board") playSfx("fanfare", VOLUME);
      if (now.phase === "reveal" || now.phase === "closed") playSfx("popcheer", VOLUME);
    }
    if (now.bingos > before.bingos) playSfx("airhorn", VOLUME);
    else if (now.drawn > before.drawn) playSfx("popcheer", VOLUME);
  }, [key, hasState, enabled]);
}
