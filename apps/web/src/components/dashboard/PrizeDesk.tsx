"use client";

import { wonPrizeSchema } from "@tan-party/contracts";
import { Check } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const winnersSchema = z.array(wonPrizeSchema);
/** The desk has no live connection, and a new winner walks up within a minute or two. */
const REFRESH_MS = 10_000;

/** Who still has to collect a prize, for the people handing them out. */
export function PrizeDesk({ eventId, needle }: { eventId: string; needle: string }) {
  const { t, loc } = useI18n();
  const path = `/v1/events/${eventId}/winners`;
  const winners = useApi(path, winnersSchema, { refetchInterval: REFRESH_MS });
  const claim = useAction(
    ({ id, claimed }: { id: string; claimed: boolean }) => api("PUT", `${path}/${id}/claim`, { claimed }),
    [path]
  );
  if (!winners.data) return <QueryGate error={winners.error} onRetry={() => void winners.refetch()} />;
  const shown = winners.data
    .filter((winner) => winner.status === "WON")
    .filter((winner) => [winner.name, loc(winner.prizeName)].some((text) => text.toLowerCase().includes(needle)))
    .sort((a, b) => Number(Boolean(a.claimedAt)) - Number(Boolean(b.claimedAt)));
  return (
    <>
      <ErrorText error={claim.error} />
      {shown.length === 0 ? <p className="p-8 text-center">{t.desk.noWinners}</p> : null}
      <ul className={cn("divide-y divide-carbon/20 rounded-[18px] px-4", shown.length > 0 && "border border-carbon")}>
        {shown.map((winner) => (
          <li key={winner.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-32">
              <p className="font-bold break-words">{winner.name}</p>
              <p className="text-sm text-ink-muted">
                {[loc(winner.prizeName), winner.department, winner.tableNo && fill(t.guest.table, { n: winner.tableNo })]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <Button
              className="shrink-0"
              variant={winner.claimedAt ? "outline" : "accent"}
              disabled={claim.isPending}
              onClick={() => claim.mutate({ id: winner.id, claimed: !winner.claimedAt })}
            >
              {winner.claimedAt ? null : <Check size={18} aria-hidden />}
              {winner.claimedAt ? t.desk.undoClaim : t.desk.handOver}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
