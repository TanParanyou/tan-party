"use client";

import { eventCodeSchema } from "@tan-party/contracts";
import { KeyRound, LayoutDashboard, QrCode } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Button, buttonClass } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { useI18n } from "@/lib/i18n";

export default function HomePage() {
  const { t } = useI18n();
  const router = useRouter();
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = eventCodeSchema.safeParse(new FormData(event.currentTarget).get("code"));
    setInvalid(!code.success);
    if (!code.success) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const asStaff = submitter instanceof HTMLButtonElement && submitter.value === "staff";
    router.push(`/${asStaff ? "staff" : "e"}/${code.data}`);
  };

  return (
    <>
      <AppHeader>
        <Link href="/dashboard" className={buttonClass()}>
          {t.home.organizer}
        </Link>
      </AppHeader>
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold">{t.home.title}</h1>
          <p className="text-ink-muted">{t.home.hint}</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input
            label={t.common.eventCode}
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={6}
            required
            aria-invalid={invalid}
            className="h-16 text-center font-display text-3xl tracking-[0.2em] uppercase"
          />
          {invalid ? (
            <p role="alert" className="text-sm font-bold">
              {t.home.invalidCode}
            </p>
          ) : null}
          <Button type="submit" variant="accent" className="min-h-14 text-base">
            {t.home.join}
          </Button>
          <Button type="submit" value="staff">
            {t.home.staff}
          </Button>
        </form>
        <ul className="divide-y divide-carbon/20 overflow-hidden rounded-card border border-carbon bg-wash text-sm">
          <li className="flex items-start gap-3 px-4 py-3">
            <QrCode size={18} aria-hidden className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">{t.home.guideGuest}</p>
              <p className="text-ink-muted">{t.home.guideGuestHint}</p>
            </div>
          </li>
          <li className="flex items-start gap-3 px-4 py-3">
            <KeyRound size={18} aria-hidden className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">{t.home.guideStaff}</p>
              <p className="text-ink-muted">{t.home.guideStaffHint}</p>
            </div>
          </li>
          <li className="flex items-start gap-3 px-4 py-3">
            <LayoutDashboard size={18} aria-hidden className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">{t.home.guideOrganizer}</p>
              <p className="text-ink-muted">{t.home.guideOrganizerHint}</p>
            </div>
          </li>
        </ul>
      </main>
    </>
  );
}
