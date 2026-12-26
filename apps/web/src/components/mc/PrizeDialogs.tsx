"use client";

import {
  createLocalizedTextFromSingleInput,
  prizePoolSchema,
  type Prize,
  type PrizePool
} from "@tan-party/contracts";
import { useState } from "react";
import { z } from "zod";
import { PhotoPicker } from "@/components/contest/PhotoPicker";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorText } from "@/components/ui/Feedback";
import { Input, Select } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

const createdSchema = z.object({ id: z.string() });
const departmentsSchema = z.array(z.string());

export function AddPrizeDialog({ base, onClose }: { base: string; onClose: () => void }) {
  const { t } = useI18n();
  const [pool, setPool] = useState<PrizePool>("CHECKED_IN");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const departments = useApi(`${base}/departments`, departmentsSchema).data ?? [];
  // Stays open: an evening has many prizes, and they are typed in one after another
  const add = useAction(
    async (element: HTMLFormElement) => {
      const form = new FormData(element);
      const created = await api("POST", `${base}/prizes`, {
        name: createLocalizedTextFromSingleInput(String(form.get("name"))),
        quantity: Number(form.get("quantity")),
        pool,
        department: form.get("department")
      });
      // The prize exists from here on: a failed photo must not leave a form that adds it twice
      element.reset();
      element.querySelector("input")?.focus();
      setPhoto(null);
      if (photo) await api("PUT", `${base}/prizes/${createdSchema.parse(created).id}/photo`, photo);
      toast(fill(t.draw.added, { name: String(form.get("name")) }));
    },
    [`${base}/prizes`]
  );
  return (
    <Dialog
      title={t.draw.addPrize}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.done}</Button>
          <Button type="submit" form="add-prize" variant="primary" isLoading={add.isPending}>
            {t.draw.addPrize}
          </Button>
        </>
      }
    >
      <form
        id="add-prize"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(event.currentTarget);
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.draw.prizeName} name="name" required maxLength={120} />
        <Input label={t.draw.quantity} name="quantity" type="number" min={1} max={500} defaultValue={1} required />
        <Select
          label={t.draw.pool}
          value={pool}
          onChange={(event) => setPool(prizePoolSchema.parse(event.target.value))}
          options={prizePoolSchema.options.map((value) => ({ value, label: t.draw[`pool${value}`] }))}
        />
        {pool !== "DEPARTMENT" ? null : departments.length > 0 ? (
          <Select
            label={t.draw.department}
            name="department"
            options={departments.map((name) => ({ value: name, label: name }))}
          />
        ) : (
          <Input label={t.draw.department} name="department" required maxLength={80} />
        )}
        <PhotoPicker photo={photo} onPick={setPhoto} />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}

export function EditPrizeDialog({ base, prize, onClose }: { base: string; prize: Prize; onClose: () => void }) {
  const { t, loc } = useI18n();
  const [pool, setPool] = useState<PrizePool>(prize.pool);
  const departments = useApi(`${base}/departments`, departmentsSchema).data ?? [];
  const save = useAction(
    async (form: FormData) => {
      const name = String(form.get("name"));
      await api("PATCH", `${base}/prizes/${prize.id}`, {
        name: createLocalizedTextFromSingleInput(name),
        quantity: Number(form.get("quantity")),
        pool,
        department: pool === "DEPARTMENT" ? form.get("department") : null
      });
      toast(fill(t.draw.updated, { name }));
      onClose();
    },
    [`${base}/prizes`]
  );
  return (
    <Dialog
      title={fill(t.draw.editPrize, { name: loc(prize.name) })}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-prize" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-prize"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(new FormData(event.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.draw.prizeName} name="name" defaultValue={loc(prize.name)} required maxLength={120} />
        <Input
          label={t.draw.quantity}
          name="quantity"
          type="number"
          min={Math.max(1, prize.quantity - prize.remaining)}
          max={500}
          defaultValue={prize.quantity}
          required
        />
        <Select
          label={t.draw.pool}
          value={pool}
          onChange={(event) => setPool(prizePoolSchema.parse(event.target.value))}
          options={prizePoolSchema.options.map((value) => ({ value, label: t.draw[`pool${value}`] }))}
        />
        {pool !== "DEPARTMENT" ? null : departments.length > 0 ? (
          <Select
            label={t.draw.department}
            name="department"
            defaultValue={prize.department ?? departments[0]}
            options={departments.map((name) => ({ value: name, label: name }))}
          />
        ) : (
          <Input label={t.draw.department} name="department" defaultValue={prize.department ?? ""} required maxLength={80} />
        )}
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}

export function PrizePhotoDialog({ base, prize, onClose }: { base: string; prize: Prize; onClose: () => void }) {
  const { t, loc } = useI18n();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const save = useAction(async (blob: Blob) => {
    await api("PUT", `${base}/prizes/${prize.id}/photo`, blob);
    onClose();
  }, [`${base}/prizes`]);
  return (
    <Dialog
      title={fill(t.draw.photoFor, { name: loc(prize.name) })}
      onClose={onClose}
      footer={
        <Button variant="primary" disabled={!photo} isLoading={save.isPending} onClick={() => photo && save.mutate(photo)}>
          {t.common.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <PhotoPicker photo={photo} onPick={setPhoto} />
        <ErrorText error={save.error} />
      </div>
    </Dialog>
  );
}
