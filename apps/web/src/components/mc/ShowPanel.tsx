"use client";

import {
  contestSchema,
  MAX_CUES,
  prizeSchema,
  quizQuestionSchema,
  type Cue,
  type NewCue
} from "@tan-party/contracts";
import { ArrowDown, ArrowUp, ListPlus, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { cn } from "@/lib/utils";
import { useCues } from "./useCues";

const prizesSchema = z.array(prizeSchema);
const questionsSchema = z.array(quizQuestionSchema);

/** Everything that can become a step: what the organizer prepared, plus scenes and ready-made games. */
function useSteps(eventId: string) {
  const { t, loc } = useI18n();
  const base = `/v1/events/${eventId}`;
  const prizes = useApi(`${base}/prizes`, prizesSchema);
  const contest = useApi(`${base}/contest`, contestSchema);
  const questions = useApi(`${livePath(eventId)}/quiz`, questionsSchema);

  const scene = (name: "welcome" | "karaoke" | "wall" | "scores"): NewCue => ({
    title: t.mc[name],
    action: { type: "scene", scene: name }
  });
  const race = (mode: "SOLO" | "TABLE"): NewCue => ({
    title: `${t.game.race} (${t.game[mode]})`,
    action: { type: "game", command: { action: "start_race", mode, seconds: 20 } }
  });
  const quiz = (questions.data ?? []).map((q): NewCue => ({
    title: fill(t.show.quizStep, { name: q.question }).slice(0, 200),
    action: { type: "game", command: { action: "start_quiz", questionId: q.id } }
  }));
  const vote = (contest.data?.categories ?? []).map((category): NewCue => ({
    title: fill(t.show.voteStep, { name: loc(category.name) }),
    action: { type: "vote", categoryId: category.id }
  }));
  const draw = (prizes.data ?? []).map((prize): NewCue => ({
    title: fill(t.show.drawStep, { name: loc(prize.name) }),
    action: { type: "prize", prizeId: prize.id }
  }));
  return {
    isReady: Boolean(prizes.data && contest.data && questions.data),
    suggested: [scene("welcome"), race("SOLO"), ...quiz, ...vote, ...draw, scene("scores")],
    groups: [
      { title: t.mc.scenes, steps: [scene("welcome"), scene("karaoke"), scene("wall"), scene("scores")] },
      {
        title: t.game.title,
        steps: [
          race("SOLO"),
          race("TABLE"),
          { title: t.game.bingo, action: { type: "game", command: { action: "start_bingo" } } } satisfies NewCue,
          ...quiz
        ]
      },
      { title: t.mc.vote, steps: vote },
      { title: t.mc.draw, steps: draw }
    ].filter((group) => group.steps.length > 0)
  };
}

export function ShowPanel({
  eventId,
  cueId,
  disabled,
  mode = "live"
}: {
  eventId: string;
  cueId: string | null;
  disabled: boolean;
  mode?: "live" | "prep";
}) {
  const { t } = useI18n();
  const { path, cues, run } = useCues(eventId);
  const steps = useSteps(eventId);
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<Cue | null>(null);
  const [deleting, setDeleting] = useState<Cue | null>(null);
  const add = useAction((added: NewCue[]) => api("POST", path, { cues: added }), [path]);
  const order = useAction((ids: string[]) => api("PUT", `${path}/order`, { ids }), [path]);
  const remove = useAction(async (id: string) => {
    await api("DELETE", `${path}/${id}`);
    setDeleting(null);
  }, [path]);
  const list = cues.data ?? [];
  const busy = order.isPending || remove.isPending;

  const move = (index: number, by: -1 | 1) => {
    const ids = list.map((cue) => cue.id);
    const [moved] = ids.splice(index, 1);
    if (moved) ids.splice(index + by, 0, moved);
    order.mutate(ids);
  };

  return (
    <Panel
      title={t.mc.show}
      action={
        <Button onClick={() => setIsAdding(true)}>
          <Plus size={18} aria-hidden />
          {t.show.add}
        </Button>
      }
    >
      <ErrorText error={add.error ?? order.error ?? remove.error ?? run.error} />
      {!cues.data ? (
        <QueryGate error={cues.error} onRetry={() => void cues.refetch()} />
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-line p-6 text-center">
          <p>{t.show.empty}</p>
          <Button
            variant="primary"
            disabled={!steps.isReady}
            isLoading={add.isPending}
            onClick={() => add.mutate(steps.suggested.slice(0, MAX_CUES))}
          >
            {add.isPending ? null : <ListPlus size={18} aria-hidden />}
            {t.show.fill}
          </Button>
        </div>
      ) : (
        <ol className="divide-y divide-line rounded-card border border-line">
          {list.map((cue, i) => (
            <CueRow
              key={cue.id}
              cue={cue}
              number={i + 1}
              isCurrent={cue.id === cueId}
              busy={busy}
              mode={mode}
              cannotRun={disabled || run.isPending}
              onRun={() => run.mutate(cue)}
              onUp={i > 0 ? () => move(i, -1) : undefined}
              onDown={i < list.length - 1 ? () => move(i, 1) : undefined}
              onEdit={() => setEditing(cue)}
              onRemove={() => setDeleting(cue)}
            />
          ))}
        </ol>
      )}
      {isAdding ? (
        <Dialog
          title={t.show.add}
          onClose={() => setIsAdding(false)}
          footer={
            <Button variant="primary" onClick={() => setIsAdding(false)}>
              {t.common.done}
            </Button>
          }
        >
          <div className="flex flex-col gap-4 pb-2">
            <p className="text-sm">{t.show.addHint}</p>
            <ErrorText error={add.error} />
            {steps.groups.map((group) => (
              <section key={group.title} className="flex flex-col gap-2">
                <h3 className="text-sm font-bold">{group.title}</h3>
                {group.steps.map((step, i) => (
                  <Button
                    key={i}
                    className="justify-start text-left"
                    disabled={add.isPending}
                    onClick={() => add.mutate([step], { onSuccess: () => toast(fill(t.show.added, { name: step.title })) })}
                  >
                    <Plus size={18} aria-hidden className="shrink-0" />
                    <span className="min-w-0 truncate">{step.title}</span>
                  </Button>
                ))}
              </section>
            ))}
          </div>
        </Dialog>
      ) : null}
      {editing ? <EditCueDialog path={path} cue={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={fill(t.show.removeTitle, { name: deleting.title })}
          body={t.show.removeBody}
          confirmLabel={t.wall.deleteConfirm}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </Panel>
  );
}

function CueRow({
  cue,
  number,
  isCurrent,
  busy,
  mode,
  cannotRun,
  onRun,
  onUp,
  onDown,
  onEdit,
  onRemove
}: {
  cue: Cue;
  number: number;
  isCurrent: boolean;
  busy: boolean;
  mode: "live" | "prep";
  cannotRun: boolean;
  onRun: () => void;
  onUp: (() => void) | undefined;
  onDown: (() => void) | undefined;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className={cn("flex flex-wrap items-center gap-1 p-2 first:rounded-t-[calc(var(--radius-card)-1px)] last:rounded-b-[calc(var(--radius-card)-1px)]", isCurrent && "bg-wash")}
    >
      <span className="w-8 shrink-0 text-center font-display text-lg tabular-nums">{number}</span>
      <span className="min-w-32 flex-1 font-bold break-words">{cue.title}</span>
      <span className="ml-auto flex gap-1">
        <Button aria-label={fill(t.show.up, { name: cue.title })} className="px-0" disabled={busy || !onUp} onClick={onUp}>
          <ArrowUp size={18} aria-hidden />
        </Button>
        <Button aria-label={fill(t.show.down, { name: cue.title })} className="px-0" disabled={busy || !onDown} onClick={onDown}>
          <ArrowDown size={18} aria-hidden />
        </Button>
        <Button aria-label={fill(t.show.editTitle, { name: cue.title })} className="px-0" disabled={busy} onClick={onEdit}>
          <Pencil size={18} aria-hidden />
        </Button>
        <Button aria-label={fill(t.show.remove, { name: cue.title })} className="px-0" disabled={busy} onClick={onRemove}>
          <Trash2 size={18} aria-hidden />
        </Button>
        {mode === "live" ? (
          <Button
            aria-label={fill(t.show.run, { name: cue.title })}
            className="px-0"
            disabled={cannotRun}
            onClick={onRun}
          >
            <Play size={18} aria-hidden />
          </Button>
        ) : null}
      </span>
    </li>
  );
}

function EditCueDialog({ path, cue, onClose }: { path: string; cue: Cue; onClose: () => void }) {
  const { t } = useI18n();
  const isRace = cue.action.type === "game" && cue.action.command.action === "start_race";
  const initialMode =
    cue.action.type === "game" && cue.action.command.action === "start_race" ? cue.action.command.mode : "SOLO";
  const initialSeconds =
    cue.action.type === "game" && cue.action.command.action === "start_race"
      ? String(cue.action.command.seconds)
      : "20";
  const [raceMode, setRaceMode] = useState<"SOLO" | "TABLE" | "DEPARTMENT">(initialMode);
  const save = useAction(async (form: FormData) => {
    const title = String(form.get("title") ?? "").trim();
    const action = isRace
      ? {
          type: "game" as const,
          command: {
            action: "start_race" as const,
            mode: raceMode,
            seconds: Number(form.get("seconds") ?? 20)
          }
        }
      : cue.action;
    await api("PATCH", `${path}/${cue.id}`, { title, action });
    toast(fill(t.show.updated, { name: title }));
    onClose();
  }, [path]);

  return (
    <Dialog
      title={fill(t.show.editTitle, { name: cue.title })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-cue" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-cue"
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.show.cueTitle} name="title" defaultValue={cue.title} required maxLength={200} autoComplete="off" />
        {isRace ? (
          <>
            <Segmented
              label={t.game.mode}
              value={raceMode}
              onChange={setRaceMode}
              options={(["SOLO", "TABLE", "DEPARTMENT"] as const).map((value) => ({ value, label: t.game[value] }))}
            />
            <Select
              label={t.game.seconds}
              name="seconds"
              defaultValue={initialSeconds}
              options={["10", "20", "30", "60"].map((value) => ({ value, label: value }))}
            />
          </>
        ) : null}
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}
