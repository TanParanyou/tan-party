"use client";

import type { Guest } from "@tan-party/contracts";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { fill, useI18n } from "@/lib/i18n";
import type { useGuests } from "./useGuests";

export function ResetDeviceDialog({
  guest,
  reset,
  onClose
}: {
  guest: Guest;
  reset: ReturnType<typeof useGuests>["reset"];
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      title={fill(t.desk.resetTitle, { name: guest.name })}
      body={fill(t.desk.resetBody, { name: guest.name })}
      confirmLabel={t.desk.resetDevice}
      isLoading={reset.isPending}
      error={reset.error}
      onConfirm={() => reset.mutate(guest, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
