"use client";

import { publicEventSchema, staffLoginResultSchema, type StaffRole } from "@tan-party/contracts";
import { useParams, useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const HOME: Record<StaffRole, string> = { MC: "mc", MODERATOR: "contest", CHECKIN: "desk" };

export default function StaffLoginPage() {
  const { t, loc } = useI18n();
  const router = useRouter();
  const { code } = useParams<{ code: string }>();
  const event = useApi(`/v1/join/${code}`, publicEventSchema);
  const login = useAction(async (pin: string) => {
    const result = staffLoginResultSchema.parse(await api("POST", `/v1/join/${code}/staff-login`, { pin }));
    router.replace(`/${HOME[result.role]}/${result.eventId}`);
  });

  if (!event.data) {
    return (
      <>
        <AppHeader />
        <QueryGate error={event.error} onRetry={() => void event.refetch()} />
      </>
    );
  }
  return (
    <div data-theme={event.data.theme}>
      <AppHeader title={loc(event.data.name)} />
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
        <h2 className="text-3xl font-bold">{t.staff.title}</h2>
        <form
          onSubmit={(submit) => {
            submit.preventDefault();
            login.mutate(String(new FormData(submit.currentTarget).get("pin")));
          }}
          className="flex flex-col gap-4"
        >
          <Input
            label={t.staff.pin}
            name="pin"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            required
            className="h-16 text-center font-display text-3xl tracking-[0.3em]"
          />
          <ErrorText error={login.error} />
          <Button type="submit" variant="accent" isLoading={login.isPending} className="min-h-12">
            {t.staff.submit}
          </Button>
        </form>
      </main>
    </div>
  );
}
