"use client";

import { staffRoleSchema, wonPrizeSchema } from "@tan-party/contracts";
import { Check, Download, Minus } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { z } from "zod";
import { CopyButton } from "@/components/admin/CopyButton";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { usePending } from "@/components/admin/usePending";
import { useEntries } from "@/components/contest/Entries";
import { CopyPanel } from "@/components/dashboard/CopyPanel";
import { useCues } from "@/components/mc/useCues";
import { QrCode } from "@/components/QrCode";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { Stats } from "@/components/ui/Stats";
import { Tag } from "@/components/ui/Tag";
import { useAction, useApi } from "@/lib/api";
import { formatDay } from "@/lib/event-status";
import { download } from "@/lib/export";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const winnersSchema = z.array(wonPrizeSchema);
/** Large enough to print on a poster. */
const QR_PIXELS = 1024;

export default function OverviewPage() {
  const { t, loc, locale } = useI18n();
  const { event, path, room } = useEvent();
  const pending = usePending(event.id);
  const winners = useApi(`${path}/winners`, winnersSchema);
  const won = winners.data?.filter(({ status }) => status === "WON");
  return (
    <>
      <PageHead
        title={loc(event.name)}
        hint={event.eventDate ? formatDay(event.eventDate, locale) : t.admin.noDate}
      >
        {event.isRehearsal ? <Tag tone="warn">{t.admin.rehearsal}</Tag> : null}
      </PageHead>
      <ErrorText error={winners.error ?? pending.error} />
      <Stats
        items={[
          {
            label: t.admin.checkedIn,
            value: room.stats?.checkedIn ?? event.checkedInCount,
            unit: fill(t.admin.ofPeople, { n: room.stats?.total ?? event.guestCount })
          },
          { label: t.admin.online, value: room.stats?.online ?? "-", unit: t.admin.devices },
          { label: t.admin.pending, value: pending.isReady ? pending.items.length : "-", unit: t.admin.items },
          {
            label: t.summary.prizesGiven,
            value: won?.filter(({ claimedAt }) => claimedAt).length ?? "-",
            unit: fill(t.admin.ofPrizes, { n: won?.length ?? "-" })
          }
        ]}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Readiness />
        <div className="grid min-w-0 gap-5">
          <GuestLink />
          <CopyPanel event={event} path={path} />
        </div>
      </div>
    </>
  );
}

function Readiness() {
  const { t, locale } = useI18n();
  const { event } = useEvent();
  const { cues } = useCues(event.id);
  const waiting = useEntries(event.id).data?.filter(({ status }) => status === "PENDING").length;
  const base = `/dashboard/${event.id}`;
  const theme = t.themes[event.theme];
  const missingPins = staffRoleSchema.options.filter((role) => !event.staffRoles.includes(role));
  const steps = cues.data?.length;
  return (
    <Panel title={t.admin.readiness}>
      <ul className="divide-y divide-line">
        <ReadyRow
          ok={event.eventDate !== null}
          title={t.admin.eventDate}
          detail={
            event.eventDate ? fill(t.admin.dateReady, { date: formatDay(event.eventDate, locale) }) : t.admin.dateMissing
          }
          href={`${base}/settings`}
          action={event.eventDate ? t.admin.edit : t.admin.addDate}
        />
        <ReadyRow
          ok={event.guestCount > 0 || event.openJoin}
          title={t.event.guests}
          detail={
            event.guestCount > 0
              ? fill(t.admin.guestsReady, { n: event.guestCount })
              : event.openJoin
                ? t.admin.guestsOpen
                : t.admin.guestsMissing
          }
          href={`${base}/guests`}
          action={event.guestCount > 0 ? t.admin.seeGuests : t.event.import}
        />
        <ReadyRow
          ok={missingPins.length === 0}
          title={t.event.staff}
          detail={
            missingPins.length === 0
              ? t.admin.pinReady
              : fill(t.admin.pinMissing, { roles: missingPins.map((role) => t.roles[role]).join(", ") })
          }
          href={`${base}/staff`}
          action={missingPins.length === 0 ? t.admin.seePins : t.event.issuePin}
        />
        {/* Nothing is claimed about these two until their lists have loaded */}
        {steps === undefined ? null : (
          <ReadyRow
            ok={steps > 0}
            title={t.mc.show}
            detail={steps > 0 ? fill(t.admin.showReady, { n: steps }) : t.admin.showMissing}
            href={steps > 0 ? `${base}/monitor` : `/mc/${event.id}`}
            action={steps > 0 ? t.admin.openMonitor : t.admin.arrangeShow}
          />
        )}
        {waiting === undefined ? null : (
          <ReadyRow
            ok={waiting === 0}
            title={t.admin.contest}
            detail={waiting === 0 ? t.admin.contestReady : fill(t.admin.contestWaiting, { n: waiting })}
            href={`${base}/contest`}
            action={t.admin.reviewPhotos}
          />
        )}
        <ReadyRow
          ok={event.logoId !== null}
          title={t.admin.brand}
          detail={fill(event.logoId ? t.admin.brandReady : t.admin.brandNoLogo, { theme })}
          href={`${base}/settings`}
          action={t.admin.edit}
        />
      </ul>
    </Panel>
  );
}

function ReadyRow({
  ok,
  title,
  detail,
  href,
  action
}: {
  ok: boolean;
  title: string;
  detail: ReactNode;
  href: string;
  action: string;
}) {
  const { t } = useI18n();
  const Icon = ok ? Check : Minus;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", ok ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn")}>
        <Icon size={16} aria-hidden />
        <span className="sr-only">{ok ? t.admin.ready : t.admin.notReady}</span>
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold">{title}</p>
        <p className="text-ink-muted">{detail}</p>
      </div>
      <Link href={href} className={buttonClass(ok ? "quiet" : "outline")}>
        {action}
      </Link>
    </li>
  );
}

function GuestLink() {
  const { t } = useI18n();
  const { event } = useEvent();
  const box = useRef<HTMLDivElement>(null);
  const url = `${window.location.origin}/e/${event.code}`;
  const save = useAction(async () => {
    const svg = box.current?.querySelector("svg");
    if (!svg) return;
    const image = new Image(QR_PIXELS, QR_PIXELS);
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = QR_PIXELS;
    canvas.getContext("2d")?.drawImage(image, 0, 0, QR_PIXELS, QR_PIXELS);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (!png) throw new Error("empty canvas");
    download(`qr-${event.code}.png`, png);
  });
  return (
    <Panel title={t.event.guestLink}>
      <div ref={box} className="flex flex-col items-center gap-2 text-center">
        <QrCode value={url} label={t.stage.qrAlt} className="w-40 rounded-lg border border-line" />
        <p className="font-mono text-xl font-semibold">{event.code}</p>
        <p className="max-w-full break-all text-ink-muted">{url}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <CopyButton text={url} label={t.admin.copyLink} />
        <Button isLoading={save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending ? null : <Download size={18} aria-hidden />}
          {t.admin.downloadQr}
        </Button>
      </div>
      <ErrorText error={save.error} />
    </Panel>
  );
}
