"use client";

import { can, wallModeSchema, type EventDetail } from "@tan-party/contracts";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { CheckinFields, NameFields, readEventForm, ThemeField } from "@/components/EventFields";
import { EventLogo } from "@/components/EventLogo";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

export default function SettingsPage() {
  const { t } = useI18n();
  const { event, path } = useEvent();
  const [discarded, setDiscarded] = useState(0);
  const { name, eventDate, checkinMode, openJoin, theme, wallMode, blockedWords } = event;
  // A new form when the saved values change or the edits are dropped, so its fields never show old ones
  const version = JSON.stringify([name, eventDate, checkinMode, openJoin, theme, wallMode, blockedWords, discarded]);
  return (
    <>
      <PageHead title={t.admin.settings} />
      <SettingsForm key={version} event={event} path={path} onDiscard={() => setDiscarded((n) => n + 1)} />
      {/* Outside the form: a logo is saved on its own with its own button */}
      <Section title={t.admin.logo} hint={t.admin.logoHint}>
        <Logo event={event} path={path} />
      </Section>
      {can(event.myRole, "event:delete") ? (
        <Section title={t.admin.dangerZone} hint={t.admin.dangerZoneHint}>
          <DeleteEventSection event={event} path={path} />
        </Section>
      ) : null}
    </>
  );
}

function parseBlockedWords(raw: string): string[] {
  const unique = new Set(
    raw
      .split(/[\n,]+/)
      .map((word) => word.trim())
      .filter(Boolean)
  );
  return [...unique].slice(0, 200);
}

function SettingsForm({ event, path, onDiscard }: { event: EventDetail; path: string; onDiscard: () => void }) {
  const { t } = useI18n();
  const [isDirty, setIsDirty] = useState(false);
  const save = useAction(async (form: FormData) => {
    await api("PATCH", path, {
      ...readEventForm(form),
      wallMode: wallModeSchema.parse(form.get("wallMode")),
      blockedWords: parseBlockedWords(String(form.get("blockedWords") ?? ""))
    });
    setIsDirty(false);
    toast(t.event.saved);
  }, [path, "/v1/events"]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (leaving: BeforeUnloadEvent) => leaving.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  return (
    <form
      onChange={() => setIsDirty(true)}
      onSubmit={(submit) => {
        submit.preventDefault();
        save.mutate(new FormData(submit.currentTarget));
      }}
      className="flex flex-col gap-6"
    >
      <Section title={t.admin.setEvent} hint={t.admin.setEventHint}>
        <NameFields event={event} />
      </Section>
      <Section title={t.admin.setCheckin} hint={t.admin.setCheckinHint}>
        <CheckinFields event={event} />
      </Section>
      <Section title={t.dashboard.theme} hint={t.admin.setBrandHint}>
        <ThemeField event={event} />
      </Section>
      <Section title={t.event.wallMode} hint={t.admin.setWallHint}>
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">{t.event.wallMode}</legend>
          {wallModeSchema.options.map((mode) => (
            <label key={mode} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5">
              <input
                type="radio"
                name="wallMode"
                value={mode}
                defaultChecked={event.wallMode === mode}
                className="mt-0.5 size-4 shrink-0 accent-carbon"
              />
              <span>
                <span className="block font-semibold">{t.event[mode]}</span>
                <span className="text-ink-muted">
                  {mode === "PRE_APPROVE" ? t.admin.wallReviewHint : t.admin.wallInstantHint}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      </Section>
      <Section title={t.admin.blockedWords} hint={t.admin.blockedWordsHint}>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          {t.admin.blockedWordsLabel}
          <textarea
            name="blockedWords"
            rows={4}
            defaultValue={event.blockedWords.join("\n")}
            placeholder={t.admin.blockedWordsPlaceholder}
            className="w-full rounded-card border border-line-strong bg-paper p-3 text-base font-normal pointer-fine:text-sm"
          />
        </label>
      </Section>
      <ErrorText error={save.error} />
      {isDirty ? (
        <div className="sticky bottom-20 z-5 flex flex-wrap items-center gap-2 rounded-card border border-line-strong bg-paper px-4 py-2.5 lg:bottom-12">
          <p role="status" className="mr-auto font-medium">
            {t.admin.unsaved}
          </p>
          <Button variant="quiet" disabled={save.isPending} onClick={onDiscard}>
            {t.admin.discard}
          </Button>
          <Button type="submit" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function Logo({ event, path }: { event: EventDetail; path: string }) {
  const { t } = useI18n();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const upload = useAction(async (blob: Blob) => {
    await api("PUT", `${path}/logo`, blob);
    setPhoto(null);
  }, [path]);
  const remove = useAction(() => api("DELETE", `${path}/logo`), [path]);
  return (
    <>
      <EventLogo event={event} className="max-h-24 self-start object-contain" />
      <PhotoPicker photo={photo} onPick={setPhoto} type="image/png" />
      <div className="flex flex-wrap gap-2 empty:hidden">
        {photo ? (
          <Button variant="primary" isLoading={upload.isPending} onClick={() => upload.mutate(photo)}>
            {t.event.saveLogo}
          </Button>
        ) : null}
        {event.logoId ? (
          <Button variant="quiet" isLoading={remove.isPending} onClick={() => remove.mutate(undefined)}>
            {t.event.removeLogo}
          </Button>
        ) : null}
      </div>
      <ErrorText error={upload.error ?? remove.error} />
    </>
  );
}

function DeleteEventSection({ event, path }: { event: EventDetail; path: string }) {
  const { t, loc } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmCode, setConfirmCode] = useState("");
  const remove = useAction(async () => {
    const query = event.isRehearsal ? "" : `?confirmCode=${encodeURIComponent(confirmCode.trim().toUpperCase())}`;
    await api("DELETE", `${path}${query}`);
    router.replace("/dashboard");
  }, ["/v1/events"]);
  const needsCode = !event.isRehearsal;
  const matched = !needsCode || confirmCode.trim().toUpperCase() === event.code;

  return (
    <>
      <Button
        variant="ember"
        className="self-start"
        onClick={() => {
          setConfirmCode("");
          remove.reset();
          setOpen(true);
        }}
      >
        <Trash2 size={18} aria-hidden />
        {t.admin.deleteEvent}
      </Button>
      {open ? (
        <ConfirmDialog
          title={fill(t.copy.deleteTitle, { name: loc(event.name) })}
          body={
            needsCode
              ? fill(t.admin.deleteLiveBody, { name: loc(event.name), code: event.code })
              : fill(t.copy.deleteBody, { name: loc(event.name) })
          }
          confirmLabel={t.copy.delete}
          confirmDisabled={!matched}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => {
            if (matched) remove.mutate(undefined);
          }}
          onClose={() => setOpen(false)}
        >
          {needsCode ? (
            <Input
              label={fill(t.admin.confirmCodeLabel, { code: event.code })}
              value={confirmCode}
              onChange={(change) => setConfirmCode(change.target.value)}
              placeholder={event.code}
              autoComplete="off"
              className="font-mono uppercase"
            />
          ) : null}
        </ConfirmDialog>
      ) : null}
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line pt-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-ink-muted">{hint}</p>
      </div>
      <div className="flex max-w-xl min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
