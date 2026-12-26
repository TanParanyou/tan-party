"use client";

import { can, type EventDetail } from "@tan-party/contracts";
import { Copy, FlaskConical, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useClone } from "@/components/admin/useClone";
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
  const clone = useClone(path);
  const remove = useAction(async () => {
    await api("DELETE", path);
    router.replace("/dashboard");
  }, ["/v1/events"]);

  if (event.isRehearsal) {
    return (
      <Panel title={t.copy.isRehearsal} className="bg-wash">
        <p className="text-sm">{t.copy.isRehearsalHint}</p>
        {can(event.myRole, "event:delete") ? (
          <Button className="self-start" onClick={() => setIsDeleting(true)}>
            <Trash2 size={18} aria-hidden />
            {t.copy.delete}
          </Button>
        ) : null}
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
  if (!can(event.myRole, "event:clone")) return null;
  return (
    <Panel title={t.copy.title}>
      <p className="text-sm text-ink-muted">{t.copy.hint}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={clone.isPending} onClick={() => clone.mutate(true)}>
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
