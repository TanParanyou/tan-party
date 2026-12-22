"use client";

import {
  quizQuestionSchema,
  type GameCommand,
  type GameView,
  type RaceMode
} from "@tan-party/contracts";
import { Play, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const questionsSchema = z.array(quizQuestionSchema);
const OPTION_FIELDS = [0, 1, 2, 3];

export function GamePanel({
  eventId,
  game,
  isLive
}: {
  eventId: string;
  game: GameView | null;
  isLive: boolean;
}) {
  const { t } = useI18n();
  const base = livePath(eventId);
  const run = useAction((command: GameCommand) => api("POST", `${base}/game`, command));
  const busy = run.isPending || !isLive;
  const [kind, setKind] = useState<GameView["kind"]>("race");

  return (
    <Panel title={t.game.title}>
      <ErrorText error={run.error} />
      {game ? (
        <div className="flex flex-col gap-3 rounded-[18px] border border-carbon bg-wash p-4">
          <p role="status" className="font-bold">
            {fill(t.game.running, { name: t.game[game.kind] })}
          </p>
          <div className="flex flex-wrap gap-2">
            {game.kind === "bingo" ? (
              <Button variant="accent" disabled={busy || game.drawn.length >= 75} onClick={() => run.mutate({ action: "draw_number" })}>
                {t.game.drawNumber}
              </Button>
            ) : game.phase === "open" ? (
              <Button variant="accent" disabled={busy} onClick={() => run.mutate({ action: "close" })}>
                {game.kind === "quiz" ? t.game.reveal : t.game.stop}
              </Button>
            ) : null}
            {game.kind === "quiz" && game.phase === "reveal" ? (
              <Button variant="accent" disabled={busy} onClick={() => run.mutate({ action: "board" })}>
                {t.game.leaderboard}
              </Button>
            ) : null}
            <Button variant="ember" disabled={busy} onClick={() => run.mutate({ action: "end" })}>
              <Square size={16} aria-hidden />
              {t.game.end}
            </Button>
          </div>
        </div>
      ) : null}
      <Segmented
        label={t.game.title}
        value={kind}
        onChange={setKind}
        options={(["race", "quiz", "bingo", "poll"] as const).map((value) => ({ value, label: t.game[value] }))}
      />
      {kind === "race" ? <RaceStart busy={busy} run={run.mutate} /> : null}
      {kind === "bingo" ? (
        <Button variant="primary" disabled={busy} onClick={() => run.mutate({ action: "start_bingo" })}>
          <Play size={18} aria-hidden />
          {t.game.startBingo}
        </Button>
      ) : null}
      {kind === "poll" ? <PollStart busy={busy} run={run.mutate} /> : null}
      {kind === "quiz" ? <QuizList eventId={eventId} busy={busy} run={run.mutate} /> : null}
    </Panel>
  );
}

interface StartProps {
  busy: boolean;
  run: (command: GameCommand) => void;
}

function RaceStart({ busy, run }: StartProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<RaceMode>("SOLO");
  const [seconds, setSeconds] = useState("20");
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label={t.game.mode}
        value={mode}
        onChange={setMode}
        options={(["SOLO", "TABLE", "DEPARTMENT"] as const).map((value) => ({ value, label: t.game[value] }))}
      />
      <Select
        label={t.game.seconds}
        value={seconds}
        onChange={(e) => setSeconds(e.target.value)}
        options={["10", "20", "30", "60"].map((value) => ({ value, label: value }))}
      />
      <Button variant="primary" disabled={busy} onClick={() => run({ action: "start_race", mode, seconds: Number(seconds) })}>
        <Play size={18} aria-hidden />
        {t.game.startRace}
      </Button>
    </div>
  );
}

const readOptions = (form: FormData) =>
  OPTION_FIELDS.map((i) => String(form.get(`option${i}`) ?? "").trim()).filter(Boolean);

function OptionInputs() {
  const { t } = useI18n();
  return OPTION_FIELDS.map((i) => (
    <Input key={i} name={`option${i}`} label={fill(t.game.option, { n: i + 1 })} required={i < 2} maxLength={80} autoComplete="off" />
  ));
}

function PollStart({ busy, run }: StartProps) {
  const { t } = useI18n();
  return (
    <form
      onSubmit={(submit) => {
        submit.preventDefault();
        const form = new FormData(submit.currentTarget);
        run({ action: "start_poll", question: String(form.get("question")), options: readOptions(form) });
      }}
      className="flex flex-col gap-3"
    >
      <Input name="question" label={t.game.question} required maxLength={200} autoComplete="off" />
      <OptionInputs />
      <Button type="submit" variant="primary" disabled={busy}>
        <Play size={18} aria-hidden />
        {t.game.startPoll}
      </Button>
    </form>
  );
}

function QuizList({ eventId, busy, run }: StartProps & { eventId: string }) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/quiz`;
  const questions = useApi(path, questionsSchema);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const add = useAction(async (form: FormData) => {
    // Blank options are dropped, so the correct one is found again by its text
    const options = readOptions(form);
    const answer = String(form.get(`option${Number(form.get("correct")) - 1}`) ?? "").trim();
    await api("POST", path, {
      question: String(form.get("question")),
      options,
      correct: options.indexOf(answer),
      seconds: Number(form.get("seconds"))
    });
    setAdding(false);
  }, [path]);
  const remove = useAction(async (id: string) => {
    await api("DELETE", `${path}/${id}`);
    setDeleting(null);
  }, [path]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden />
          {t.game.addQuestion}
        </Button>
        <Button disabled={busy} onClick={() => run({ action: "reset_scores" })}>
          {t.game.resetScores}
        </Button>
      </div>
      {!questions.data ? (
        <QueryGate error={questions.error} onRetry={() => void questions.refetch()} />
      ) : questions.data.length === 0 ? (
        <p className="text-sm">{t.game.noQuestions}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {questions.data.map((q) => (
            <li key={q.id} className="flex items-center gap-2 rounded-[18px] border border-carbon p-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{q.question}</p>
                <p className="text-sm">{q.options[q.correct]}</p>
              </div>
              <Button disabled={busy} onClick={() => run({ action: "start_quiz", questionId: q.id })}>
                <Play size={18} aria-hidden />
                {t.game.ask}
              </Button>
              <Button aria-label={fill(t.game.deleteQuestion, { name: q.question })} className="px-0" onClick={() => setDeleting(q.id)}>
                <Trash2 size={18} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <Dialog
          title={t.game.addQuestion}
          onClose={() => setAdding(false)}
          footer={
            <Button type="submit" form="add-question" variant="primary" isLoading={add.isPending}>
              {t.common.save}
            </Button>
          }
        >
          <form
            id="add-question"
            onSubmit={(submit) => {
              submit.preventDefault();
              add.mutate(new FormData(submit.currentTarget));
            }}
            className="flex flex-col gap-3 pb-2"
          >
            <Input name="question" label={t.game.question} required maxLength={200} autoComplete="off" />
            <OptionInputs />
            <Input name="correct" type="number" min={1} max={4} defaultValue={1} label={t.game.correctOption} required />
            <Input name="seconds" type="number" min={5} max={60} defaultValue={20} label={t.game.seconds} required />
            <ErrorText error={add.error} />
          </form>
        </Dialog>
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={t.game.deleteTitle}
          body={t.game.deleteBody}
          confirmLabel={t.wall.deleteConfirm}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
