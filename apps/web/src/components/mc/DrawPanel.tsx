"use client";

import {
  createLocalizedTextFromSingleInput,
  drawAnimationSchema,
  drawHistorySchema,
  drawResultSchema,
  forfeitReasonSchema,
  MAX_BATCH_DRAW,
  prizePoolSchema,
  prizeSchema,
  type AuditEntry,
  type ClientMessage,
  type DrawAnimation,
  type ForfeitReason,
  type Prize,
  type PrizePool,
  type RoomState,
  type Winner
} from "@tan-party/contracts";
import { Dices, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const prizeListSchema = z.array(prizeSchema);
const redrawResultSchema = z.object({ result: drawResultSchema.nullable() });

interface DrawPanelProps {
  eventId: string;
  state: RoomState;
  isDrawing: boolean;
  isLive: boolean;
  send: (message: ClientMessage) => void;
}

export function DrawPanel({ eventId, state, isDrawing, isLive, send }: DrawPanelProps) {
  const { t, loc } = useI18n();
  const base = `/v1/events/${eventId}`;
  const refresh = [`${base}/prizes`, `${base}/draws`];
  const prizes = useApi(`${base}/prizes`, prizeListSchema);
  const history = useApi(`${base}/draws`, drawHistorySchema);

  const [animation, setAnimation] = useState<DrawAnimation>(state.prize?.animation ?? "SLOT");
  const [count, setCount] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [deleting, setDeleting] = useState<Prize | null>(null);
  const [redrawing, setRedrawing] = useState<Winner | null>(null);
  const [reason, setReason] = useState<ForfeitReason>("NO_SHOW");

  // The selection lives in the room, so two MCs always see the same prize
  const selected = prizes.data?.find((prize) => prize.id === state.prize?.id);
  const batch = Math.max(1, Math.min(count, selected?.remaining ?? 1));

  const run = useAction(async (prizeId: string) => {
    const result = drawResultSchema.parse(
      await api("POST", `${base}/draws`, { prizeId, count: batch, animation })
    );
    return { result, requested: batch };
  }, refresh);
  const redraw = useAction(async (winner: Winner) => {
    const response = await api("POST", `${base}/winners/${winner.id}/redraw`, { reason, animation });
    setRedrawing(null);
    return redrawResultSchema.parse(response).result;
  }, refresh);
  const remove = useAction(async (prize: Prize) => {
    await api("DELETE", `${base}/prizes/${prize.id}`);
    setDeleting(null);
  }, refresh);

  const select = (prize: Prize) => {
    run.reset();
    redraw.reset();
    send({ type: "prize_select", prize: { id: prize.id, name: prize.name, animation } });
  };

  const statusById = new Map(history.data?.winners.map((winner) => [winner.id, winner.status]));
  const roundWinners = isDrawing ? [] : (state.draw?.winners ?? []);

  return (
    <div className="grid min-w-0 gap-6">
      <Panel
        title={t.mc.draw}
        action={
          <Button onClick={() => setIsAdding(true)}>
            <Plus size={18} aria-hidden />
            {t.draw.addPrize}
          </Button>
        }
      >
        {!prizes.data ? (
          <QueryGate error={prizes.error} onRetry={() => void prizes.refetch()} />
        ) : prizes.data.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-carbon p-6 text-center">{t.draw.noPrizes}</p>
        ) : (
          <ul aria-label={t.draw.prizes} className="flex max-h-80 flex-col gap-2 overflow-y-auto p-0.5">
            {prizes.data.map((prize) => (
              <li key={prize.id} className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={prize.id === selected?.id}
                  disabled={!isLive || isDrawing || prize.remaining === 0}
                  onClick={() => select(prize)}
                  className={cn(
                    "flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 rounded-[18px] border border-carbon px-4 py-2 text-left disabled:opacity-50",
                    prize.id === selected?.id && "bg-carbon text-paper disabled:opacity-100"
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-bold break-words">{loc(prize.name)}</span>
                    <span className="block text-sm">{prize.department ?? t.draw[`pool${prize.pool}`]}</span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums">
                    {fill(t.draw.remaining, { n: prize.remaining, total: prize.quantity })}
                  </span>
                </button>
                {prize.remaining === prize.quantity ? (
                  <Button
                    aria-label={fill(t.draw.deletePrize, { name: loc(prize.name) })}
                    disabled={isDrawing}
                    onClick={() => setDeleting(prize)}
                    className="shrink-0 px-0"
                  >
                    <Trash2 size={18} aria-hidden />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <Segmented
          label={t.draw.animation}
          value={animation}
          onChange={setAnimation}
          options={drawAnimationSchema.options.map((value) => ({ value, label: t.draw[value] }))}
        />
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label={t.draw.count}
            type="number"
            min={1}
            max={MAX_BATCH_DRAW}
            value={count}
            onChange={(event) =>
              setCount(Math.max(1, Math.min(MAX_BATCH_DRAW, Math.trunc(event.target.valueAsNumber) || 1)))
            }
            wrapperClassName="w-36"
          />
          <Button
            variant="primary"
            className="min-h-12 flex-1 text-base"
            disabled={!selected || selected.remaining === 0 || !isLive || isDrawing}
            isLoading={run.isPending}
            onClick={() => selected && run.mutate(selected.id)}
          >
            {run.isPending ? null : <Dices size={20} aria-hidden />}
            {isDrawing ? t.draw.running : selected ? fill(t.draw.run, { n: batch }) : t.draw.selectFirst}
          </Button>
        </div>
        <ErrorText error={run.error} />
        {run.data && run.data.result.winners.length < run.data.requested && !isDrawing ? (
          <p role="status" className="text-sm font-bold">
            {fill(t.draw.fewer, { n: run.data.result.winners.length })}
          </p>
        ) : null}
        {redraw.isSuccess && !redraw.data ? (
          <p role="status" className="text-sm font-bold">
            {t.draw.noReplacement}
          </p>
        ) : null}

        {roundWinners.length > 0 ? (
          <div>
            <h3 className="mb-1 font-bold">{t.draw.winners}</h3>
            <ul className="divide-y divide-carbon/20">
              {roundWinners.map((winner) => (
                <WinnerRow
                  key={winner.id}
                  winner={winner}
                  forfeited={statusById.get(winner.id) === "FORFEITED"}
                  onRedraw={() => {
                    redraw.reset();
                    setRedrawing(winner);
                  }}
                />
              ))}
            </ul>
          </div>
        ) : null}
      </Panel>

      <details className="rounded-[18px] border border-carbon p-4">
        <summary className="min-h-11 content-center font-bold">{t.draw.history}</summary>
        {!history.data ? (
          <QueryGate error={history.error} onRetry={() => void history.refetch()} />
        ) : (
          <History
            // The draw is saved before the reel stops; keep it hidden here until the stage shows it
            winners={isDrawing ? [] : history.data.winners}
            audit={isDrawing ? [] : history.data.audit}
            onRedraw={(winner) => {
              redraw.reset();
              setRedrawing(winner);
            }}
          />
        )}
      </details>

      {isAdding ? <AddPrizeDialog base={base} onClose={() => setIsAdding(false)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={t.draw.deleteTitle}
          body={fill(t.draw.deleteBody, { name: loc(deleting.name) })}
          confirmLabel={t.draw.delete}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {redrawing ? (
        <ConfirmDialog
          title={fill(t.draw.redrawTitle, { name: redrawing.name })}
          body={fill(t.draw.redrawBody, { name: redrawing.name })}
          confirmLabel={t.draw.redraw}
          isLoading={redraw.isPending}
          error={redraw.error}
          onConfirm={() => redraw.mutate(redrawing)}
          onClose={() => setRedrawing(null)}
        >
          <Segmented
            label={t.draw.reason}
            value={reason}
            onChange={setReason}
            options={forfeitReasonSchema.options.map((value) => ({ value, label: t.draw[value] }))}
          />
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

function WinnerRow({
  winner,
  forfeited,
  detail,
  onRedraw
}: {
  winner: Winner;
  forfeited: boolean;
  detail?: string;
  onRedraw: () => void;
}) {
  const { t } = useI18n();
  const meta = [detail, winner.department, winner.tableNo && fill(t.guest.table, { n: winner.tableNo })];
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className={cn("font-bold break-words", forfeited && "line-through")}>{winner.name}</p>
        <p className="text-sm text-ink-muted">{meta.filter(Boolean).join(", ")}</p>
      </div>
      {forfeited ? (
        <span className="shrink-0 text-sm font-bold">{t.draw.forfeited}</span>
      ) : (
        <Button onClick={onRedraw}>{t.draw.redraw}</Button>
      )}
    </li>
  );
}

function History({
  winners,
  audit,
  onRedraw
}: z.infer<typeof drawHistorySchema> & { onRedraw: (winner: Winner) => void }) {
  const { t, loc, locale } = useI18n();
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const describe = ({ action, detail }: AuditEntry) =>
    fill(t.draw[`audit${action}`], {
      prize: detail.prizeName ? loc(detail.prizeName) : "",
      names: detail.names?.join(", ") ?? "",
      reason: detail.reason ? t.draw[detail.reason] : "",
      role: z.enum(["MC", "MODERATOR", "CHECKIN"]).safeParse(detail.role).data ?? ""
    });

  if (audit.length === 0) return <p className="py-2 text-sm">{t.draw.noHistory}</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y divide-carbon/20">
        {winners.map((winner) => (
          <WinnerRow
            key={winner.id}
            winner={winner}
            detail={loc(winner.prizeName)}
            forfeited={winner.status === "FORFEITED"}
            onRedraw={() => onRedraw(winner)}
          />
        ))}
      </ul>
      <ol className="flex flex-col gap-1 border-t border-carbon pt-3 text-sm">
        {audit.map((entry) => (
          <li key={entry.id} className="flex gap-3">
            <time dateTime={entry.createdAt} className="shrink-0 tabular-nums">
              {time.format(new Date(entry.createdAt))}
            </time>
            <span>
              <strong>{entry.actor}</strong> {describe(entry)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AddPrizeDialog({ base, onClose }: { base: string; onClose: () => void }) {
  const { t } = useI18n();
  const [pool, setPool] = useState<PrizePool>("CHECKED_IN");
  const add = useAction(
    async (form: FormData) => {
      await api("POST", `${base}/prizes`, {
        name: createLocalizedTextFromSingleInput(String(form.get("name"))),
        quantity: Number(form.get("quantity")),
        pool,
        department: form.get("department")
      });
      onClose();
    },
    [`${base}/prizes`]
  );
  return (
    <Dialog
      title={t.draw.addPrize}
      onClose={onClose}
      footer={
        <Button type="submit" form="add-prize" variant="primary" isLoading={add.isPending}>
          {t.draw.addPrize}
        </Button>
      }
    >
      <form
        id="add-prize"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(new FormData(event.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.draw.prizeName} name="name" required maxLength={120} />
        <Input label={t.draw.quantity} name="quantity" type="number" min={1} max={500} defaultValue={1} required />
        <Select
          label={t.draw.pool}
          value={pool}
          onChange={(event) => setPool(prizePoolSchema.parse(event.target.value))}
          options={prizePoolSchema.options.map((value) => ({ value, label: t.draw[`pool${value}`] }))}
        />
        {pool === "DEPARTMENT" ? <Input label={t.draw.department} name="department" required maxLength={80} /> : null}
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}
