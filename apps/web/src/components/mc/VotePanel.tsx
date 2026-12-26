"use client";

import {
  contestSchema,
  createLocalizedTextFromSingleInput,
  tallySchema,
  type StageVote,
  type UpdateCategoryInput,
  type VoteCategory
} from "@tan-party/contracts";
import { Pencil, Plus, Trash2, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Checkbox, Input } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TALLY_POLL_MS = 4_000;

interface VotePanelProps {
  eventId: string;
  onStage: StageVote | null;
  isDrawing: boolean;
  mode?: "live" | "prep";
}

export function VotePanel({ eventId, onStage, isDrawing, mode = "live" }: VotePanelProps) {
  const { t, loc } = useI18n();
  const base = `/v1/events/${eventId}/contest`;
  const contest = useApi(base, contestSchema);
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState<VoteCategory | null>(null);
  const [deleting, setDeleting] = useState<VoteCategory | null>(null);
  const remove = useAction(
    async (category: VoteCategory) => {
      await api("DELETE", `${base}/categories/${category.id}`);
      setDeleting(null);
    },
    [base]
  );

  return (
    <Panel
      title={t.vote.categories}
      action={
        <div className="flex flex-wrap gap-2">
          <Link href={`/contest/${eventId}`} target="_blank" className={buttonClass()}>
            {t.vote.manage}
          </Link>
          <Button onClick={() => setIsAdding(true)}>
            <Plus size={18} aria-hidden />
            {t.vote.addCategory}
          </Button>
        </div>
      }
    >
      {!contest.data ? (
        <QueryGate error={contest.error} onRetry={() => void contest.refetch()} />
      ) : contest.data.categories.length === 0 ? (
        <p className="rounded-card border border-dashed border-line p-6 text-center">{t.vote.noCategories}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {contest.data.categories.map((category) => (
            <CategoryCard
              key={category.id}
              base={base}
              category={category}
              onStage={onStage?.categoryId === category.id ? onStage : null}
              disabled={isDrawing}
              mode={mode}
              onEdit={() => setEditing(category)}
              onDelete={() => setDeleting(category)}
            />
          ))}
        </ul>
      )}
      {isAdding ? <AddCategoryDialog base={base} onClose={() => setIsAdding(false)} /> : null}
      {editing ? <EditCategoryDialog base={base} category={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={t.vote.deleteTitle}
          body={fill(t.vote.deleteBody, { name: loc(deleting.name) })}
          confirmLabel={t.vote.delete}
          isLoading={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </Panel>
  );
}

function CategoryCard({
  base,
  category,
  onStage,
  disabled,
  mode,
  onEdit,
  onDelete
}: {
  base: string;
  category: VoteCategory;
  onStage: StageVote | null;
  disabled: boolean;
  mode: "live" | "prep";
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, loc } = useI18n();
  const path = `${base}/categories/${category.id}`;
  const tally = useApi(
    `${path}/tally`,
    tallySchema,
    category.status === "OPEN" ? { refetchInterval: TALLY_POLL_MS } : {}
  );
  const update = useAction((patch: UpdateCategoryInput) => api("PATCH", path, patch), [base, `${path}/tally`]);
  const reveal = useAction((step: number) => api("POST", `${path}/reveal`, { step }), [base]);
  const busy = disabled || update.isPending || reveal.isPending;
  const announced = category.revealStep > 0;

  return (
    <li className={cn("flex flex-col gap-3 rounded-card border border-line p-4", onStage && "bg-wash")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold break-words">{loc(category.name)}</h3>
          <p className="text-sm">
            {[
              announced ? t.vote.announced : t.vote[category.status],
              fill(t.vote.quotaOf, { n: category.quota }),
              category.blind ? t.vote.hidden : t.vote.live
            ].join(", ")}
          </p>
          <p role="status" className="text-sm font-bold tabular-nums">
            {fill(t.vote.voters, { n: tally.data?.voters ?? 0 })}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {announced ? null : (
            <Button
              aria-label={fill(t.vote.editCategory, { name: loc(category.name) })}
              disabled={busy}
              onClick={onEdit}
              className="px-0"
            >
              <Pencil size={18} aria-hidden />
            </Button>
          )}
          {tally.data?.voters === 0 ? (
            <Button
              aria-label={fill(t.vote.deleteCategory, { name: loc(category.name) })}
              disabled={busy}
              onClick={onDelete}
              className="px-0"
            >
              <Trash2 size={18} aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>
      {mode === "live" ? (
        <div className="flex flex-wrap gap-2">
          {category.status === "OPEN" ? (
            <Button variant="ember" disabled={busy} onClick={() => update.mutate({ status: "CLOSED" })}>
              {t.vote.close}
            </Button>
          ) : announced ? null : (
            <Button
              variant={category.status === "DRAFT" ? "accent" : "outline"}
              disabled={busy}
              onClick={() => update.mutate({ status: "OPEN" })}
            >
              {category.status === "DRAFT" ? t.vote.open : t.vote.reopen}
            </Button>
          )}
          {category.status === "CLOSED" && !(onStage?.isFinal ?? false) ? (
            <Button variant="primary" disabled={busy} onClick={() => reveal.mutate(category.revealStep + 1)}>
              <Trophy size={18} aria-hidden />
              {t.vote.reveal}
            </Button>
          ) : null}
          {onStage ? null : (
            <Button disabled={busy} onClick={() => update.mutate({})}>
              {t.vote.show}
            </Button>
          )}
        </div>
      ) : null}
      {announced ? null : (
        <Checkbox
          label={t.vote.blind}
          checked={category.blind}
          disabled={busy}
          onChange={(event) =>
            update.mutate({
              blind: event.target.checked,
              ...(mode === "prep" ? { showOnStage: false } : {})
            })
          }
        />
      )}
      <ErrorText error={update.error ?? reveal.error} />
    </li>
  );
}

function EditCategoryDialog({
  base,
  category,
  onClose
}: {
  base: string;
  category: VoteCategory;
  onClose: () => void;
}) {
  const { t, loc } = useI18n();
  const save = useAction(
    async (form: FormData) => {
      const name = String(form.get("name"));
      await api("PATCH", `${base}/categories/${category.id}`, {
        name: createLocalizedTextFromSingleInput(name),
        quota: Number(form.get("quota")),
        blind: form.get("blind") === "on",
        showOnStage: false
      });
      toast(fill(t.vote.updated, { name }));
      onClose();
    },
    [base]
  );
  return (
    <Dialog
      title={fill(t.vote.editCategory, { name: loc(category.name) })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-category" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-category"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(new FormData(event.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.vote.categoryName} name="name" defaultValue={loc(category.name)} required maxLength={120} autoComplete="off" />
        <Input label={t.vote.quota} name="quota" type="number" min={1} max={10} defaultValue={category.quota} required />
        <Checkbox label={t.vote.blind} name="blind" defaultChecked={category.blind} />
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}

function AddCategoryDialog({ base, onClose }: { base: string; onClose: () => void }) {
  const { t } = useI18n();
  const add = useAction(
    async (form: FormData) => {
      await api("POST", `${base}/categories`, {
        name: createLocalizedTextFromSingleInput(String(form.get("name"))),
        quota: Number(form.get("quota")),
        blind: form.get("blind") === "on"
      });
      onClose();
    },
    [base]
  );
  return (
    <Dialog
      title={t.vote.addCategory}
      onClose={onClose}
      footer={
        <Button type="submit" form="add-category" variant="primary" isLoading={add.isPending}>
          {t.vote.addCategory}
        </Button>
      }
    >
      <form
        id="add-category"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(new FormData(event.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.vote.categoryName} name="name" required maxLength={120} autoComplete="off" />
        <Input label={t.vote.quota} name="quota" type="number" min={1} max={10} defaultValue={1} required />
        <Checkbox label={t.vote.blind} name="blind" defaultChecked />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}
