let offset = 0;

/**
 * Learns the server's clock from a message that carries it. The network only ever makes `now` look
 * older, so within one connection the largest difference is the most accurate.
 */
export function syncClock(now: number, isFirst: boolean): void {
  const seen = now - Date.now();
  offset = isFirst ? seen : Math.max(offset, seen);
}

/** The time every screen agrees on, whatever the phone's own clock says. */
export const serverNow = (): number => Date.now() + offset;
