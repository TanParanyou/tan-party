"use client";

import { eventSummarySchema, publicEventSchema } from "@tan-party/contracts";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/AppHeader";
import { EventFields, readEventForm } from "@/components/EventFields";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { useQueryClient } from "@tanstack/react-query";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { useLoginRedirect } from "@/lib/use-login-redirect";

const EVENTS = "/v1/events";
const eventListSchema = z.array(eventSummarySchema);

export default function DashboardPage() {
  const { t, loc } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const events = useApi(EVENTS, eventListSchema);
  useLoginRedirect(events.error);

  const create = useAction(async (form: FormData) => {
    const event = publicEventSchema.parse(await api("POST", EVENTS, readEventForm(form)));
    router.push(`/dashboard/${event.id}`);
  }, [EVENTS]);
  const signOut = useAction(async () => {
    await api("POST", "/auth/sign-out", {});
    queryClient.clear();
    router.replace("/login");
  });

  return (
    <>
      <AppHeader>
        <Button onClick={() => signOut.mutate(undefined)} isLoading={signOut.isPending}>
          {t.login.signOut}
        </Button>
      </AppHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-3xl font-bold">{t.dashboard.title}</h2>
          <Button variant="primary" onClick={() => setIsCreating(true)}>
            <Plus size={18} aria-hidden />
            {t.dashboard.create}
          </Button>
        </div>
        {!events.data ? (
          <QueryGate error={events.error} onRetry={() => void events.refetch()} />
        ) : events.data.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-carbon p-8 text-center">{t.dashboard.empty}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.data.map((event) => (
              <li key={event.id} data-theme={event.theme}>
                <Link
                  href={`/dashboard/${event.id}`}
                  className="flex h-full flex-col gap-6 rounded-[18px] border border-carbon bg-wash p-5"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold">{loc(event.name)}</span>
                    {event.isRehearsal ? (
                      <span className="rounded-full border border-carbon bg-accent px-3 text-sm font-bold">
                        {t.copy.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-auto flex flex-wrap items-end justify-between gap-2">
                    <span className="text-sm">
                      {fill(t.dashboard.checkedInOf, { n: event.checkedInCount, total: event.guestCount })}
                    </span>
                    <span className="font-display text-2xl leading-none">{event.code}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      {isCreating ? (
        <Dialog
          title={t.dashboard.create}
          onClose={() => setIsCreating(false)}
          footer={
            <Button type="submit" form="create-event" variant="primary" isLoading={create.isPending}>
              {t.dashboard.create}
            </Button>
          }
        >
          <form
            id="create-event"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(new FormData(event.currentTarget));
            }}
            className="flex flex-col gap-4 pb-2"
          >
            <EventFields />
            <ErrorText error={create.error} />
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
