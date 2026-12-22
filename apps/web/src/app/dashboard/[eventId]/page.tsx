"use client";

import {
  eventDetailSchema,
  importResultSchema,
  issuedPinSchema,
  MAX_IMPORT_ROWS,
  staffRoleSchema,
  type EventDetail,
  type StaffRole,
  type WallMode
} from "@tan-party/contracts";
import { ChartNoAxesColumn, Check, Copy, MonitorPlay, Shirt, SlidersHorizontal, UserCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { CopyPanel } from "@/components/dashboard/CopyPanel";
import { EventLogo } from "@/components/EventLogo";
import { EventFields, readEventForm } from "@/components/EventFields";
import { QrCode } from "@/components/QrCode";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { decodeCsv, parseGuests } from "@/lib/guest-csv";
import { readXlsx } from "@/lib/xlsx";
import { fill, useI18n } from "@/lib/i18n";
import { useLoginRedirect } from "@/lib/use-login-redirect";

export default function EventPage() {
  const { t, loc } = useI18n();
  const { eventId } = useParams<{ eventId: string }>();
  const path = `/v1/events/${eventId}`;
  const { data: event, error, refetch } = useApi(path, eventDetailSchema);
  useLoginRedirect(error);

  if (!event) {
    return (
      <>
        <AppHeader />
        <QueryGate error={error} onRetry={() => void refetch()} />
      </>
    );
  }
  return (
    <div data-theme={event.theme}>
      <AppHeader title={loc(event.name)}>
        <Link href="/dashboard" className={buttonClass()}>
          {t.dashboard.title}
        </Link>
      </AppHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <nav className="flex flex-wrap gap-3">
          <Link href={`/mc/${event.id}`} className={buttonClass("primary")}>
            <SlidersHorizontal size={18} aria-hidden />
            {t.event.openConsole}
          </Link>
          <Link href={`/stage/${event.id}`} target="_blank" className={buttonClass()}>
            <MonitorPlay size={18} aria-hidden />
            {t.event.openStage}
          </Link>
          <Link href={`/desk/${event.id}`} className={buttonClass()}>
            <UserCheck size={18} aria-hidden />
            {t.event.openDesk}
          </Link>
          <Link href={`/contest/${event.id}`} className={buttonClass()}>
            <Shirt size={18} aria-hidden />
            {t.contest.entries}
          </Link>
          <Link href={`/dashboard/${event.id}/summary`} className={buttonClass()}>
            <ChartNoAxesColumn size={18} aria-hidden />
            {t.summary.title}
          </Link>
        </nav>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="grid gap-6">
            <CopyPanel event={event} path={path} />
            <ImportPanel event={event} path={path} />
          </div>
          <div className="grid gap-6">
            <SharePanel event={event} />
            <StaffPanel event={event} path={path} />
            <SettingsPanel event={event} path={path} />
            <BrandingPanel event={event} path={path} />
          </div>
        </div>
      </main>
    </div>
  );
}

function SharePanel({ event }: { event: EventDetail }) {
  const { t } = useI18n();
  const url = `${window.location.origin}/e/${event.code}`;
  return (
    <Panel title={t.event.guestLink}>
      <div className="flex flex-wrap items-center gap-4">
        <QrCode value={url} label={t.stage.qrAlt} className="w-32 rounded-[10px] border border-carbon" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <p className="font-display text-3xl">{event.code}</p>
          <p className="max-w-full text-sm break-all text-ink-muted">{url}</p>
          <CopyButton text={url} />
        </div>
      </div>
    </Panel>
  );
}

function CopyButton({ text }: { text: string }) {
  const { t } = useI18n();
  return (
    <Button onClick={() => void navigator.clipboard.writeText(text).then(() => toast(t.common.copied))}>
      <Copy size={18} aria-hidden />
      {t.common.copy}
    </Button>
  );
}

function ImportPanel({ event, path }: { event: EventDetail; path: string }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const { rows, skipped } = useMemo(() => parseGuests(text), [text]);
  const tooMany = rows.length > MAX_IMPORT_ROWS;
  const [unreadable, setUnreadable] = useState(false);
  const importGuests = useAction(async () => {
    const result = importResultSchema.parse(await api("POST", `${path}/guests/import`, { rows }));
    setText("");
    return result;
  }, [path, `${path}/guests`]);

  return (
    <Panel
      title={t.event.guests}
      action={<span className="text-sm font-bold">{fill(t.event.guestCount, { n: event.guestCount })}</span>}
    >
      <p className="text-sm text-ink-muted">{t.event.importHint}</p>
      <label className={buttonClass("outline", "relative cursor-pointer self-start focus-within:outline-2 focus-within:outline-offset-2")}>
        {t.event.chooseFile}
        <input
          type="file"
          accept=".xlsx,.csv,text/csv,text/plain"
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={async (change) => {
            const file = change.target.files?.[0];
            change.target.value = "";
            if (!file) return;
            setUnreadable(false);
            try {
              const buffer = await file.arrayBuffer();
              setText(/\.xlsx$/i.test(file.name) ? await readXlsx(buffer) : decodeCsv(buffer));
            } catch {
              setUnreadable(true);
            }
          }}
        />
      </label>
      {unreadable ? (
        <p role="alert" className="text-sm font-bold">
          {t.event.unreadable}
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        {t.event.pasteLabel}
        <textarea
          value={text}
          onChange={(change) => setText(change.target.value)}
          rows={8}
          className="w-full rounded-[18px] border border-carbon p-4 text-base font-medium"
        />
      </label>
      {rows.length > 0 ? (
        <p className="text-sm font-bold" role="status">
          {tooMany
            ? fill(t.event.tooMany, { max: MAX_IMPORT_ROWS })
            : fill(t.event.preview, { n: rows.length })}
        </p>
      ) : null}
      {skipped.length > 0 ? (
        <p className="text-sm">{fill(t.event.skipped, { lines: skipped.slice(0, 10).join(", ") })}</p>
      ) : null}
      {importGuests.data && !text ? (
        <p role="status" className="text-sm font-bold">
          {fill(t.event.imported, { total: importGuests.data.total })}
        </p>
      ) : null}
      <ErrorText error={importGuests.error} />
      <Button
        variant="accent"
        disabled={rows.length === 0 || tooMany}
        isLoading={importGuests.isPending}
        onClick={() => importGuests.mutate(undefined)}
      >
        {t.event.import}
      </Button>
    </Panel>
  );
}

function StaffPanel({ event, path }: { event: EventDetail; path: string }) {
  const { t } = useI18n();
  const [replacing, setReplacing] = useState<StaffRole | null>(null);
  const issue = useAction(
    async (role: StaffRole) => {
      const pin = issuedPinSchema.parse(await api("POST", `${path}/pins/${role}`, {}));
      setReplacing(null);
      return pin;
    },
    [path]
  );
  const url = `${window.location.origin}/staff/${event.code}`;
  return (
    <Panel title={t.event.staff} action={<CopyButton text={url} />}>
      <p className="text-sm break-words text-ink-muted">{fill(t.event.staffHint, { url })}</p>
      <ul className="flex flex-col divide-y divide-carbon/20">
        {staffRoleSchema.options.map((role) => {
          const active = event.staffRoles.includes(role);
          return (
            <li key={role} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-bold">{t.roles[role]}</p>
                {issue.data?.role === role ? (
                  <p role="status">
                    <span className="block font-display text-3xl tracking-[0.12em]">{issue.data.pin}</span>
                    <span className="text-sm">{t.event.pinOnce}</span>
                  </p>
                ) : (
                  <p className="text-sm text-ink-muted">{active ? t.event.pinActive : t.event.pinNone}</p>
                )}
              </div>
              <Button
                disabled={issue.isPending}
                onClick={() => (active ? setReplacing(role) : issue.mutate(role))}
              >
                {active ? t.event.replacePin : t.event.issuePin}
              </Button>
            </li>
          );
        })}
      </ul>
      {replacing ? (
        <ConfirmDialog
          title={fill(t.event.replaceTitle, { role: t.roles[replacing] })}
          body={t.event.replaceBody}
          confirmLabel={t.event.replacePin}
          isLoading={issue.isPending}
          error={issue.error}
          onConfirm={() => issue.mutate(replacing)}
          onClose={() => setReplacing(null)}
        />
      ) : (
        <ErrorText error={issue.error} />
      )}
    </Panel>
  );
}

function SettingsPanel({ event, path }: { event: EventDetail; path: string }) {
  const { t } = useI18n();
  const save = useAction((form: FormData) => api("PATCH", path, readEventForm(form)), [path, "/v1/events"]);
  return (
    <Panel title={t.event.settings}>
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4"
      >
        <EventFields event={event} />
        <ErrorText error={save.error} />
        <Button type="submit" isLoading={save.isPending}>
          {save.isSuccess ? <Check size={18} aria-hidden /> : null}
          {save.isSuccess ? t.event.saved : t.common.save}
        </Button>
      </form>
    </Panel>
  );
}

function BrandingPanel({ event, path }: { event: EventDetail; path: string }) {
  const { t } = useI18n();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const upload = useAction(async (blob: Blob) => {
    await api("PUT", `${path}/logo`, blob);
    setPhoto(null);
  }, [path]);
  const remove = useAction(() => api("DELETE", `${path}/logo`), [path]);
  const wall = useAction((wallMode: WallMode) => api("PATCH", path, { wallMode }), [path]);
  return (
    <Panel title={t.event.branding}>
      <EventLogo event={event} className="max-h-24 self-start object-contain" />
      <PhotoPicker photo={photo} onPick={setPhoto} type="image/png" />
      <div className="flex flex-wrap gap-2">
        {photo ? (
          <Button variant="accent" isLoading={upload.isPending} onClick={() => upload.mutate(photo)}>
            {t.event.saveLogo}
          </Button>
        ) : null}
        {event.logoId ? (
          <Button isLoading={remove.isPending} onClick={() => remove.mutate(undefined)}>
            {t.event.removeLogo}
          </Button>
        ) : null}
      </div>
      <p className="text-sm font-bold">{t.event.wallMode}</p>
      <Segmented
        label={t.event.wallMode}
        value={event.wallMode}
        onChange={(mode) => wall.mutate(mode)}
        options={(["PRE_APPROVE", "INSTANT"] as const).map((value) => ({ value, label: t.event[value] }))}
      />
      <ErrorText error={upload.error ?? remove.error ?? wall.error} />
    </Panel>
  );
}
