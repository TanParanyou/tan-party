"use client";

import {
  eventDetailSchema,
  eventSummaryReportSchema,
  type EventSummaryReport,
  type GameView
} from "@tan-party/contracts";
import { Download, Images } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Bars } from "@/components/live/Bars";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { useAction, useApi } from "@/lib/api";
import { download, toCsv, zipFiles } from "@/lib/export";
import { fill, useI18n } from "@/lib/i18n";
import { wallPhotoUrl } from "@/lib/live";
import { useLoginRedirect } from "@/lib/use-login-redirect";

const DOWNLOADS_AT_ONCE = 6;
const TOP_SCORES = 10;
const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/webp": "webp" };

export default function SummaryPage() {
  const { t, loc } = useI18n();
  const { eventId } = useParams<{ eventId: string }>();
  const path = `/v1/events/${eventId}`;
  const event = useApi(path, eventDetailSchema);
  const report = useApi(`${path}/summary`, eventSummaryReportSchema);
  const error = event.error ?? report.error;
  useLoginRedirect(error);

  if (!event.data || !report.data) {
    return (
      <>
        <AppHeader />
        <QueryGate error={error} onRetry={() => void Promise.all([event.refetch(), report.refetch()])} />
      </>
    );
  }
  const { guests, winners, scores, games, photos } = report.data;
  const kept = winners.filter((winner) => winner.status === "WON");
  const claimed = kept.filter((winner) => winner.claimedAt).length;
  const numbers = [
    { label: t.summary.arrived, value: `${guests.checkedIn}/${guests.total}` },
    { label: t.summary.prizesGiven, value: `${claimed}/${kept.length}` },
    { label: t.summary.gamesPlayed, value: String(games.length) },
    { label: t.summary.photos, value: String(photos.length) }
  ];
  return (
    <div data-theme={event.data.theme}>
      <AppHeader title={loc(event.data.name)}>
        <Link href={`/dashboard/${eventId}`} className={buttonClass()}>
          {t.common.back}
        </Link>
      </AppHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <h2 className="text-3xl font-bold">{t.summary.title}</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {numbers.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse rounded-[18px] border border-carbon bg-wash p-4">
              <dt className="text-sm">{label}</dt>
              <dd className="font-display text-4xl tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Winners winners={winners} code={event.data.code} />
          <Scores scores={scores} code={event.data.code} />
          <Panel title={t.summary.games}>
            {games.length === 0 ? <p className="text-sm">{t.summary.noGames}</p> : null}
            {games.map((game) => (
              <details key={game.id} className="border-t border-carbon/20 first-of-type:border-0">
                <summary className="min-h-11 content-center font-bold">{gameTitle(game.result, t.game)}</summary>
                <div className="py-2">
                  <GameResult game={game.result} />
                </div>
              </details>
            ))}
          </Panel>
          <Album eventId={eventId} code={event.data.code} photos={photos} />
        </div>
      </main>
    </div>
  );
}

const gameTitle = (game: GameView, names: Record<GameView["kind"], string>) =>
  "question" in game ? `${names[game.kind]}: ${game.question}` : names[game.kind];

function GameResult({ game }: { game: GameView }) {
  const { t } = useI18n();
  if (game.kind === "bingo") return <p>{game.winners.join(", ") || t.summary.noWinner}</p>;
  const rows =
    game.kind === "poll"
      ? game.options.map((name, i) => ({ name, score: game.counts[i] ?? 0 }))
      : game.leaders;
  return rows.length > 0 ? <Bars rows={rows} /> : <p>{t.summary.noWinner}</p>;
}

function Winners({ winners, code }: { winners: EventSummaryReport["winners"]; code: string }) {
  const { t, loc, locale } = useI18n();
  const time = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  const status = (winner: (typeof winners)[number]) =>
    winner.status === "FORFEITED" ? t.draw.forfeited : winner.claimedAt ? t.draw.claimed : t.summary.waiting;
  const save = () =>
    download(
      `winners-${code}.csv`,
      toCsv([
        [t.draw.prizeName, t.summary.name, t.draw.department, t.summary.table, t.summary.status, t.summary.drawnAt, t.summary.claimedAt],
        ...winners.map((winner) => [
          loc(winner.prizeName),
          winner.name,
          winner.department ?? "",
          winner.tableNo ?? "",
          status(winner),
          time.format(new Date(winner.drawnAt)),
          winner.claimedAt ? time.format(new Date(winner.claimedAt)) : ""
        ])
      ])
    );
  return (
    <Panel
      title={t.summary.winners}
      action={
        <Button disabled={winners.length === 0} onClick={save}>
          <Download size={18} aria-hidden />
          {t.summary.csv}
        </Button>
      }
    >
      {winners.length === 0 ? <p className="text-sm">{t.draw.noHistory}</p> : null}
      <ul className="max-h-96 divide-y divide-carbon/20 overflow-y-auto">
        {winners.map((winner) => (
          <li key={winner.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-bold break-words">{winner.name}</p>
              <p className="text-sm text-ink-muted">{loc(winner.prizeName)}</p>
            </div>
            <span className="shrink-0 text-sm font-bold">{status(winner)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Scores({ scores, code }: { scores: EventSummaryReport["scores"]; code: string }) {
  const { t } = useI18n();
  const save = () =>
    download(
      `scores-${code}.csv`,
      toCsv([
        [t.summary.name, t.draw.department, t.summary.table, t.summary.points],
        ...scores.map((person) => [person.name, person.department ?? "", person.table ?? "", person.score])
      ])
    );
  return (
    <Panel
      title={t.points.people}
      action={
        <Button disabled={scores.length === 0} onClick={save}>
          <Download size={18} aria-hidden />
          {t.summary.csv}
        </Button>
      }
    >
      {scores.length === 0 ? <p className="text-sm">{t.points.empty}</p> : <Bars rows={scores.slice(0, TOP_SCORES)} />}
    </Panel>
  );
}

function Album({ eventId, code, photos }: { eventId: string; code: string; photos: EventSummaryReport["photos"] }) {
  const { t } = useI18n();
  const [done, setDone] = useState(0);
  const save = useAction(async () => {
    setDone(0);
    const files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
    // shortcut: the album is built in memory, fine for a few hundred compressed photos; stream it if events grow
    for (let i = 0; i < photos.length; i += DOWNLOADS_AT_ONCE) {
      files.push(
        ...(await Promise.all(
          photos.slice(i, i + DOWNLOADS_AT_ONCE).map(async ({ photoId, name }, j) => {
            const response = await fetch(wallPhotoUrl(eventId, photoId));
            if (!response.ok) throw new Error(`photo ${response.status}`);
            const extension = EXTENSIONS[response.headers.get("content-type") ?? ""] ?? "jpg";
            const number = String(i + j + 1).padStart(3, "0");
            const safeName = name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "_");
            setDone((n) => n + 1);
            return { name: `${number}-${safeName}.${extension}`, data: new Uint8Array(await response.arrayBuffer()) };
          })
        ))
      );
    }
    download(`photos-${code}.zip`, zipFiles(files), "application/zip");
  });
  return (
    <Panel
      title={t.summary.album}
      action={
        <Button disabled={photos.length === 0} isLoading={save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending ? null : <Images size={18} aria-hidden />}
          {save.isPending ? `${done}/${photos.length}` : t.summary.downloadAll}
        </Button>
      }
    >
      <ErrorText error={save.error} />
      {photos.length === 0 ? <p className="text-sm">{t.summary.noPhotos}</p> : null}
      <ul className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto">
        {photos.map(({ photoId, name }) => (
          <li key={photoId}>
            <img
              src={wallPhotoUrl(eventId, photoId)}
              alt={fill(t.wall.photoBy, { name })}
              loading="lazy"
              className="aspect-square w-full rounded-[10px] border border-carbon bg-mist object-cover"
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
