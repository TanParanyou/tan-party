"use client";

import {
  checkinModeSchema,
  createEventSchema,
  themePresetSchema,
  type PublicEvent
} from "@tan-party/contracts";
import { useI18n } from "@/lib/i18n";
import { Checkbox, Input, Select } from "./ui/Field";

/** Shared by "create event" and "event settings". Read back with readEventForm. */
export function EventFields({ event }: { event?: PublicEvent }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-4">
      <Input label={t.dashboard.nameTh} name="nameTh" defaultValue={event?.name.th} required maxLength={120} />
      <Input label={t.dashboard.nameEn} name="nameEn" defaultValue={event?.name.en} maxLength={120} />
      <Select
        label={t.dashboard.theme}
        name="theme"
        defaultValue={event?.theme}
        options={themePresetSchema.options.map((value) => ({ value, label: t.themes[value] }))}
      />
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
    </div>
  );
}

export function readEventForm(form: FormData) {
  const th = String(form.get("nameTh"));
  return createEventSchema.parse({
    name: { th, en: String(form.get("nameEn")).trim() || th },
    theme: form.get("theme"),
    checkinMode: form.get("checkinMode"),
    openJoin: form.get("openJoin") === "on"
  });
}
