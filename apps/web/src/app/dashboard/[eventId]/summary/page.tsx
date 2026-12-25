"use client";

import {
  eventSummaryReportSchema,
  type EventSummaryReport,
  type GameView
} from "@tan-party/contracts";
import { Download, Images } from "lucide-react";
import { useState } from "react";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { Bars } from "@/components/live/Bars";
import { Button } from "@/components/ui/Button";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Stats } from "@/components/ui/Stats";
import { Cell, EmptyState, Row, Table } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { useAction, useApi } from "@/lib/api";
import { download, toCsv, zipFiles } from "@/lib/export";
import { fill, useI18n } from "@/lib/i18n";
import { wallPhotoUrl } from "@/lib/live";

const DOWNLOADS_AT_ONCE = 6;
const TOP_SCORES = 10;
const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/webp": "webp" };

export default function SummaryPage() {
  const { t } = useI18n();
  const { event, path } = useEvent();
  const report = useApi(`${path}/summary`, eventSummaryReportSchema);
  if (!report.data) return <QueryGate error={report.error} onRetry={() => void report.refetch()} />;
  const { guests, winners, scores, games, photos } = report.data;
  const kept = winners.filter((winner) => winner.status === "WON");
  return (
    <>
      <PageHead title={t.admin.summary} />
      <Stats
        items={[
          { label: t.summary.arrived, value: guests.checkedIn, unit: fill(t.admin.ofPeople, { n: guests.total }) },
          {
            label: t.summary.prizesGiven,
            value: kept.filter((winner) => winner.claimedAt).length,
            unit: fill(t.admin.ofPrizes, { n: kept.length })
          },
          { label: t.summary.gamesPlayed, value: games.length },
          { label: t.summary.photos, value: photos.length }
        ]}
      />
      <Winners winners={winners} code={event.code} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Scores scores={scores} code={event.code} />
        <Panel title={t.summary.games}>
          {games.length === 0 ? <p className="text-ink-muted">{t.summary.noGames}</p> : null}
          {games.map((game) => (
            <details key={game.id} className="border-t border-line first-of-type:border-0">
              <summary className="min-h-11 content-center font-semibold">{gameTitle(game.result, t.game)}</summary>
              <div className="py-2">
                <GameResult game={game.result} />
              </div>
            </details>
          ))}
        </Panel>
      </div>
      <Album eventId={event.id} code={event.code} photos={photos} />
    </>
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
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t.summary.winners}</h2>
        <Button disabled={winners.length === 0} onClick={save}>
          <Download size={18} aria-hidden />
          {t.summary.csv}
        </Button>
      </div>
      {winners.length === 0 ? (
        <EmptyState title={t.draw.noHistory} />
      ) : (
        <Table head={[t.summary.name, t.draw.prizeName, t.admin.department, t.admin.table, t.summary.drawnAt, t.summary.status]}>
          {winners.map((winner) => (
            <Row key={winner.id}>
              <Cell wide className="font-semibold break-words">
                {winner.name}
              </Cell>
              <Cell wide>{loc(winner.prizeName)}</Cell>
              <Cell className="text-ink-muted">{winner.department}</Cell>
              <Cell {...(winner.tableNo ? { label: t.admin.table } : {})}>{winner.tableNo}</Cell>
              <Cell className="font-mono text-ink-muted">{time.format(new Date(winner.drawnAt))}</Cell>
              <Cell>
                <Tag tone={winner.status === "FORFEITED" ? "neutral" : winner.claimedAt ? "ok" : "warn"}>{status(winner)}</Tag>
              </Cell>
            </Row>
          ))}
        </Table>
      )}
    </section>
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
      {scores.length === 0 ? <p className="text-ink-muted">{t.points.empty}</p> : <Bars rows={scores.slice(0, TOP_SCORES)} />}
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
      {photos.length === 0 ? <p className="text-ink-muted">{t.summary.noPhotos}</p> : null}
      <ul className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5 lg:grid-cols-8">
        {photos.map(({ photoId, name }) => (
          <li key={photoId}>
            <img
              src={wallPhotoUrl(eventId, photoId)}
              alt={fill(t.wall.photoBy, { name })}
              loading="lazy"
              className="aspect-square w-full rounded-lg border border-line bg-mist object-cover"
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
