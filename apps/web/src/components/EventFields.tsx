"use client";

import {
  checkinModeSchema,
  createEventSchema,
  themePresetSchema,
  type PublicEvent
} from "@tan-party/contracts";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Checkbox, Input, Select } from "./ui/Field";

type Fields = { event?: PublicEvent };

/** The "create event" form. Settings shows the same groups in sections. Read back with readEventForm. */
export function EventFields() {
  return (
    <div className="flex flex-col gap-4">
      <NameFields />
      <ThemeField />
      <CheckinFields />
    </div>
  );
}

export function NameFields({ event }: Fields) {
  const { t } = useI18n();
  return (
    <>
      <Input label={t.dashboard.nameTh} name="nameTh" defaultValue={event?.name.th} required maxLength={120} />
      <Input label={t.dashboard.nameEn} name="nameEn" defaultValue={event?.name.en} maxLength={120} />
      <Input label={t.admin.eventDate} name="eventDate" type="date" defaultValue={event?.eventDate ?? ""} />
    </>
  );
}

export function CheckinFields({ event }: Fields) {
  const { t } = useI18n();
  return (
    <>
      <Select
        label={t.dashboard.checkinMode}
        name="checkinMode"
        defaultValue={event?.checkinMode}
        options={checkinModeSchema.options.map((value) => ({
          value,
          label: value === "NAME" ? t.dashboard.modeName : t.dashboard.modeCode
        }))}
      />
      <Checkbox label={t.dashboard.openJoin} name="openJoin" defaultChecked={event?.openJoin} />
    </>
  );
}

const SWATCHES = ["bg-ribbon", "bg-accent", "bg-accent-2"];

export function ThemeField({ event }: Fields) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-bold">{t.dashboard.theme}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {themePresetSchema.options.map((theme) => (
          <label
            key={theme}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-card border border-line-strong px-4 font-medium has-checked:border-carbon has-checked:bg-wash"
          >
            <input
              type="radio"
              name="theme"
              value={theme}
              defaultChecked={theme === (event?.theme ?? "neon")}
              className="size-4 shrink-0 accent-carbon"
            />
            {t.themes[theme]}
            <span aria-hidden data-theme={theme} className="live ml-auto flex">
              {SWATCHES.map((color) => (
                <span key={color} className={cn("-ml-1 size-5 rounded-full border border-line-strong", color)} />
              ))}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function readEventForm(form: FormData) {
  const th = String(form.get("nameTh"));
  return createEventSchema.parse({
    name: { th, en: String(form.get("nameEn")).trim() || th },
    theme: form.get("theme"),
    checkinMode: form.get("checkinMode"),
    openJoin: form.get("openJoin") === "on",
    eventDate: form.get("eventDate") || null
  });
}
