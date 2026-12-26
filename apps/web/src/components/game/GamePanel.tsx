"use client";

import {
  quizQuestionSchema,
  type CreateQuizQuestionInput,
  type GameCommand,
  type GameView,
  type QuizQuestion,
  type RaceMode
} from "@tan-party/contracts";
import { ListPlus, Pencil, Play, Plus, Square, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Input, Segmented, Select } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { decodeCsv } from "@/lib/guest-csv";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { parseQuizQuestions } from "@/lib/quiz-csv";
import { readXlsx } from "@/lib/xlsx";

const questionsSchema = z.array(quizQuestionSchema);
const OPTION_FIELDS = [0, 1, 2, 3];
const useQuestions = (eventId: string) => useApi(`${livePath(eventId)}/quiz`, questionsSchema);

export function GamePanel({
  eventId,
  game,
  isLive,
  mode = "live"
}: {
  eventId: string;
  game: GameView | null;
  isLive: boolean;
  mode?: "live" | "prep";
}) {
  const { t } = useI18n();
  const base = livePath(eventId);
  const run = useAction((command: GameCommand) => api("POST", `${base}/game`, command));
  const busy = run.isPending || !isLive;
  const [kind, setKind] = useState<GameView["kind"]>(mode === "prep" ? "quiz" : (game?.kind ?? "race"));
  const [confirmEnd, setConfirmEnd] = useState(false);
  // The next one after the question on screen, so a round runs on a single button
  const questions = useQuestions(eventId).data ?? [];
  const asked = game?.kind === "quiz" ? questions.findIndex((q) => q.question === game.question) : -1;
  const nextQuestion = asked >= 0 ? questions[asked + 1] : undefined;
  const kindOptions = mode === "prep" ? (["quiz", "poll"] as const) : (["race", "quiz", "bingo", "poll"] as const);

  return (
    <Panel title={t.game.title}>
      <ErrorText error={run.error} />
      {mode === "live" && game ? (
        <div className="flex flex-col gap-3 rounded-card border border-line bg-wash p-4">
          <p role="status" className="font-bold">
            {fill(t.game.running, { name: t.game[game.kind] })}
          </p>
          <div className="flex flex-wrap gap-2">
            {game.kind === "bingo" ? (
              <Button variant="primary" disabled={busy || game.drawn.length >= 75} onClick={() => run.mutate({ action: "draw_number" })}>
                {t.game.drawNumber}
              </Button>
            ) : game.phase === "open" ? (
              <Button variant="primary" disabled={busy} onClick={() => run.mutate({ action: "close" })}>
                {game.kind === "quiz" ? t.game.reveal : t.game.stop}
              </Button>
            ) : null}
            {game.kind === "quiz" && game.phase !== "open" && nextQuestion ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => run.mutate({ action: "start_quiz", questionId: nextQuestion.id })}
              >
                <Play size={18} aria-hidden />
                {t.game.nextQuestion}
              </Button>
            ) : null}
            {game.kind === "quiz" && game.phase === "reveal" ? (
              <Button disabled={busy} onClick={() => run.mutate({ action: "board" })}>
                {t.game.leaderboard}
              </Button>
            ) : null}
            <Button variant="ember" disabled={busy} onClick={() => setConfirmEnd(true)}>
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
        options={kindOptions.map((value) => ({ value, label: t.game[value] }))}
      />
      {mode === "live" && kind === "race" ? <RaceStart busy={busy} run={run.mutate} /> : null}
      {mode === "live" && kind === "bingo" ? (
        <Button variant="primary" disabled={busy} onClick={() => run.mutate({ action: "start_bingo" })}>
          <Play size={18} aria-hidden />
          {t.game.startBingo}
        </Button>
      ) : null}
      {kind === "poll" ? <PollStart eventId={eventId} busy={busy} mode={mode} run={run.mutate} /> : null}
      {kind === "quiz" ? <QuizList eventId={eventId} busy={busy} mode={mode} run={run.mutate} /> : null}
      {confirmEnd ? (
        <ConfirmDialog
          title={t.game.endTitle}
          body={t.game.endBody}
          confirmLabel={t.game.end}
          isLoading={run.isPending}
          error={run.error}
          onConfirm={() => {
            run.mutate({ action: "end" });
            setConfirmEnd(false);
          }}
          onClose={() => setConfirmEnd(false)}
        />
      ) : null}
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

function PollStart({ eventId, busy, mode, run }: StartProps & { eventId: string; mode: "live" | "prep" }) {
  const { t } = useI18n();
  const cues = `${livePath(eventId)}/cues`;
  const save = useAction(async (command: Extract<GameCommand, { action: "start_poll" }>) => {
    const title = `${t.game.poll}: ${command.question}`.slice(0, 200);
    await api("POST", cues, { cues: [{ title, action: { type: "game", command } }] });
    toast(fill(t.show.added, { name: command.question }));
  }, [cues]);
  return (
    <form
      onSubmit={(submit) => {
        submit.preventDefault();
        const form = new FormData(submit.currentTarget);
        const command = {
          action: "start_poll" as const,
          question: String(form.get("question")),
          options: readOptions(form)
        };
        const { submitter } = submit.nativeEvent as SubmitEvent;
        if (mode === "prep" || submitter?.getAttribute("value") === "save") save.mutate(command);
        else run(command);
      }}
      className="flex flex-col gap-3"
    >
      <Input name="question" label={t.game.question} required maxLength={200} autoComplete="off" />
      <OptionInputs />
      {mode === "live" ? (
        <Button type="submit" variant="primary" disabled={busy}>
          <Play size={18} aria-hidden />
          {t.game.startPoll}
        </Button>
      ) : null}
      <Button type="submit" value="save" variant={mode === "prep" ? "primary" : "outline"} isLoading={save.isPending}>
        {save.isPending ? null : <ListPlus size={18} aria-hidden />}
        {t.show.saveForLater}
      </Button>
      <ErrorText error={save.error} />
    </form>
  );
}

function QuizList({ eventId, busy, mode, run }: StartProps & { eventId: string; mode: "live" | "prep" }) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/quiz`;
  const questions = useQuestions(eventId);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<QuizQuestion | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // Stays open: questions are written several at a time
  const add = useAction(async (element: HTMLFormElement) => {
    const form = new FormData(element);
    // Blank options are dropped, so the correct one is found again by its text
    const options = readOptions(form);
    const answer = String(form.get(`option${String(form.get("correct"))}`) ?? "").trim();
    await api("POST", path, {
      question: String(form.get("question")),
      options,
      correct: options.indexOf(answer),
      seconds: Number(form.get("seconds"))
    });
    toast(t.game.questionAdded);
    element.reset();
    element.querySelector("input")?.focus();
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
        <Button onClick={() => setImporting(true)}>
          <Upload size={18} aria-hidden />
          {t.game.importQuestions}
        </Button>
        {mode === "live" ? (
          <Button disabled={busy} onClick={() => setConfirmReset(true)}>
            {t.game.resetScores}
          </Button>
        ) : null}
      </div>
      {!questions.data ? (
        <QueryGate error={questions.error} onRetry={() => void questions.refetch()} />
      ) : questions.data.length === 0 ? (
        <p className="text-sm text-ink-muted">{t.game.noQuestions}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {questions.data.map((q) => (
            <li key={q.id} className="flex items-center gap-2 rounded-card border border-line p-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{q.question}</p>
                <p className="text-sm text-ink-muted">{q.options[q.correct]}</p>
              </div>
              {mode === "live" ? (
                <Button disabled={busy} onClick={() => run({ action: "start_quiz", questionId: q.id })}>
                  <Play size={18} aria-hidden />
                  {t.game.ask}
                </Button>
              ) : null}
              <Button aria-label={fill(t.game.editQuestion, { name: q.question })} className="px-0" onClick={() => setEditing(q)}>
                <Pencil size={18} aria-hidden />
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
            <>
              <Button onClick={() => setAdding(false)}>{t.common.done}</Button>
              <Button type="submit" form="add-question" variant="primary" isLoading={add.isPending}>
                {t.common.save}
              </Button>
            </>
          }
        >
          <form
            id="add-question"
            onSubmit={(submit) => {
              submit.preventDefault();
              add.mutate(submit.currentTarget);
            }}
            className="flex flex-col gap-3 pb-2"
          >
            <Input name="question" label={t.game.question} required maxLength={200} autoComplete="off" />
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-bold">{t.game.correctOption}</legend>
              {OPTION_FIELDS.map((i) => (
                <div key={i} className="flex items-end gap-2">
                  <label className="flex size-12 shrink-0 cursor-pointer items-center justify-center">
                    <span className="sr-only">{fill(t.game.markCorrect, { n: i + 1 })}</span>
                    <input type="radio" name="correct" value={i} defaultChecked={i === 0} className="size-6 accent-carbon" />
                  </label>
                  <Input
                    name={`option${i}`}
                    label={fill(t.game.option, { n: i + 1 })}
                    required={i < 2}
                    maxLength={80}
                    autoComplete="off"
                    wrapperClassName="flex-1"
                  />
                </div>
              ))}
            </fieldset>
            <Input name="seconds" type="number" min={5} max={60} defaultValue={20} label={t.game.seconds} required />
            <ErrorText error={add.error} />
          </form>
        </Dialog>
      ) : null}
      {editing ? <EditQuestionDialog path={path} question={editing} onClose={() => setEditing(null)} /> : null}
      {importing ? <ImportQuestionsDialog path={path} onClose={() => setImporting(false)} /> : null}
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
      {confirmReset ? (
        <ConfirmDialog
          title={t.game.resetScoresTitle}
          body={t.game.resetScoresBody}
          confirmLabel={t.game.resetScores}
          isLoading={busy}
          onConfirm={() => {
            run({ action: "reset_scores" });
            setConfirmReset(false);
          }}
          onClose={() => setConfirmReset(false)}
        />
      ) : null}
    </div>
  );
}

function EditQuestionDialog({
  path,
  question,
  onClose
}: {
  path: string;
  question: QuizQuestion;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const save = useAction(async (form: FormData) => {
    const options = readOptions(form);
    const answer = String(form.get(`option${String(form.get("correct"))}`) ?? "").trim();
    await api("PATCH", `${path}/${question.id}`, {
      question: String(form.get("question")),
      options,
      correct: Math.max(0, options.indexOf(answer)),
      seconds: Number(form.get("seconds"))
    });
    toast(t.game.questionUpdated);
    onClose();
  }, [path]);

  return (
    <Dialog
      title={fill(t.game.editQuestion, { name: question.question })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-question" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-question"
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-3 pb-2"
      >
        <Input name="question" label={t.game.question} defaultValue={question.question} required maxLength={200} autoComplete="off" />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-bold">{t.game.correctOption}</legend>
          {OPTION_FIELDS.map((i) => (
            <div key={i} className="flex items-end gap-2">
              <label className="flex size-12 shrink-0 cursor-pointer items-center justify-center">
                <span className="sr-only">{fill(t.game.markCorrect, { n: i + 1 })}</span>
                <input
                  type="radio"
                  name="correct"
                  value={i}
                  defaultChecked={i === question.correct}
                  className="size-6 accent-carbon"
                />
              </label>
              <Input
                name={`option${i}`}
                label={fill(t.game.option, { n: i + 1 })}
                defaultValue={question.options[i] ?? ""}
                required={i < 2}
                maxLength={80}
                autoComplete="off"
                wrapperClassName="flex-1"
              />
            </div>
          ))}
        </fieldset>
        <Input name="seconds" type="number" min={5} max={60} defaultValue={question.seconds} label={t.game.seconds} required />
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}

function ImportQuestionsDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<{ rows: CreateQuizQuestionInput[]; skipped: number[] } | null>(null);
  const [fileError, setFileError] = useState<Error | null>(null);

  const importAction = useAction(
    async (questions: CreateQuizQuestionInput[]) => {
      await api("POST", `${path}/import`, { questions });
      toast(fill(t.game.importedCount, { n: questions.length }));
      onClose();
    },
    [path]
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    try {
      const buffer = await file.arrayBuffer();
      const raw = /\.xlsx$/i.test(file.name) ? await readXlsx(buffer) : decodeCsv(buffer);
      setText(raw);
      setParsed(parseQuizQuestions(raw));
    } catch (error) {
      setFileError(error instanceof Error ? error : new Error("Invalid file"));
    }
  };

  return (
    <Dialog
      title={t.game.importQuestions}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button
            variant="primary"
            disabled={!parsed || parsed.rows.length === 0}
            isLoading={importAction.isPending}
            onClick={() => parsed && importAction.mutate(parsed.rows)}
          >
            {t.game.importQuestions}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="text-sm text-ink-muted">{t.game.importHint}</p>
        <Input
          label={t.game.importFile}
          type="file"
          accept=".csv,.xlsx,.tsv,text/csv"
          onChange={(event) => void handleFile(event.target.files?.[0])}
          className="py-2.5"
        />
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          {t.game.importPaste}
          <textarea
            value={text}
            rows={5}
            onChange={(event) => {
              const next = event.target.value;
              setText(next);
              setParsed(next.trim() ? parseQuizQuestions(next) : null);
            }}
            placeholder={t.game.importExample}
            className="w-full rounded-card border border-line-strong bg-paper p-3 font-mono text-xs font-normal"
          />
        </label>
        {parsed ? (
          <p role="status" className="text-sm font-semibold">
            {fill(t.game.importPreview, { n: parsed.rows.length, skipped: parsed.skipped.length })}
          </p>
        ) : null}
        <ErrorText error={fileError ?? importAction.error} />
      </div>
    </Dialog>
  );
}
