"use client";

import { createGuestSchema, guestSchema, updateGuestSchema, type Guest } from "@tan-party/contracts";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ErrorText } from "@/components/ui/Feedback";
import { Checkbox, Input } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

export function AddGuestDialog({
  eventId,
  defaultCheckedIn = false,
  onClose
}: {
  eventId: string;
  defaultCheckedIn?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const base = `/v1/events/${eventId}`;
  const add = useAction(async (form: FormData) => {
    const input = createGuestSchema.parse({
      name: String(form.get("name") ?? ""),
      code: String(form.get("code") ?? ""),
      department: String(form.get("department") ?? ""),
      tableNo: String(form.get("tableNo") ?? ""),
      checkedIn: form.get("checkedIn") === "on"
    });
    const created = guestSchema.parse(await api("POST", `${base}/guests`, input));
    toast(fill(t.admin.guestAdded, { name: created.name }));
    onClose();
  }, [base, `${base}/guests`]);

  return (
    <Dialog
      title={t.admin.addGuest}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="add-guest" variant="primary" isLoading={add.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="add-guest"
        onSubmit={(submit) => {
          submit.preventDefault();
          add.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.admin.guestName} name="name" required maxLength={120} autoComplete="off" />
        <Input label={t.admin.guestCode} name="code" maxLength={40} autoComplete="off" />
        <div className="grid grid-cols-2 gap-3">
          <Input label={t.admin.department} name="department" maxLength={80} autoComplete="off" />
          <Input label={t.admin.table} name="tableNo" maxLength={20} autoComplete="off" />
        </div>
        <Checkbox label={t.admin.guestCheckinNow} name="checkedIn" defaultChecked={defaultCheckedIn} />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}

export function EditGuestDialog({
  eventId,
  guest,
  onClose
}: {
  eventId: string;
  guest: Guest;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const base = `/v1/events/${eventId}`;
  const save = useAction(async (form: FormData) => {
    const input = updateGuestSchema.parse({
      name: String(form.get("name") ?? ""),
      code: String(form.get("code") ?? ""),
      department: String(form.get("department") ?? ""),
      tableNo: String(form.get("tableNo") ?? "")
    });
    await api("PATCH", `${base}/guests/${guest.id}`, input);
    toast(fill(t.admin.guestUpdated, { name: input.name }));
    onClose();
  }, [base, `${base}/guests`]);

  return (
    <Dialog
      title={t.admin.editGuest}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="edit-guest" variant="primary" isLoading={save.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="edit-guest"
        onSubmit={(submit) => {
          submit.preventDefault();
          save.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.admin.guestName} name="name" defaultValue={guest.name} required maxLength={120} autoComplete="off" />
        <Input label={t.admin.guestCode} name="code" defaultValue={guest.code ?? ""} maxLength={40} autoComplete="off" />
        <div className="grid grid-cols-2 gap-3">
          <Input label={t.admin.department} name="department" defaultValue={guest.department ?? ""} maxLength={80} autoComplete="off" />
          <Input label={t.admin.table} name="tableNo" defaultValue={guest.tableNo ?? ""} maxLength={20} autoComplete="off" />
        </div>
        <ErrorText error={save.error} />
      </form>
    </Dialog>
  );
}
