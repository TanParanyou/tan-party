"use client";

import { publicEventSchema, type EventDetail } from "@tan-party/contracts";
import { Copy, FlaskConical, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText, Panel } from "@/components/ui/Feedback";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

/** Try the whole evening with simulated guests, or reuse the setup for the next party. */
export function CopyPanel({ event, path }: { event: EventDetail; path: string }) {
  const { t, loc } = useI18n();
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const clone = useAction(async (rehearsal: boolean) => {
    const copy = publicEventSchema.parse(await api("POST", `${path}/clone`, { rehearsal }));
    router.push(rehearsal ? `/mc/${copy.id}` : `/dashboard/${copy.id}`);
  }, ["/v1/events"]);
  const remove = useAction(async () => {
    await api("DELETE", path);
    router.replace("/dashboard");
  }, ["/v1/events"]);

  if (event.isRehearsal) {
    return (
      <Panel title={t.copy.isRehearsal} className="bg-accent">
        <p className="text-sm">{t.copy.isRehearsalHint}</p>
        <Button className="self-start" onClick={() => setIsDeleting(true)}>
          <Trash2 size={18} aria-hidden />
          {t.copy.delete}
        </Button>
        {isDeleting ? (
          <ConfirmDialog
            title={t.copy.deleteTitle}
            body={fill(t.copy.deleteBody, { name: loc(event.name) })}
            confirmLabel={t.copy.delete}
            isLoading={remove.isPending}
            error={remove.error}
            onConfirm={() => remove.mutate(undefined)}
            onClose={() => setIsDeleting(false)}
          />
        ) : null}
      </Panel>
    );
  }
  return (
    <Panel title={t.copy.title}>
      <p className="text-sm text-ink-muted">{t.copy.hint}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="accent" disabled={clone.isPending} onClick={() => clone.mutate(true)}>
          <FlaskConical size={18} aria-hidden />
          {t.copy.rehearse}
        </Button>
        <Button disabled={clone.isPending} onClick={() => clone.mutate(false)}>
          <Copy size={18} aria-hidden />
          {t.copy.clone}
        </Button>
      </div>
      <ErrorText error={clone.error} />
    </Panel>
  );
}
