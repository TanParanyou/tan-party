"use client";

import type { EventRole, PublicEvent } from "@tan-party/contracts";
import { LayoutDashboard, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Tag";
import { api, useAction } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/** Consistent role indicator, return link for organizers, and PIN switch/logout for staff pages. */
export function StaffBar({ event, role }: { event: PublicEvent; role: EventRole }) {
  const { t } = useI18n();
  const router = useRouter();
  const logout = useAction(async () => {
    await api("POST", `/v1/join/${event.code}/staff-logout`, {});
    router.replace(`/staff/${event.code}`);
  });
  const label =
    role === "ADMIN"
      ? t.roles.ADMIN
      : role === "MC" || role === "MODERATOR" || role === "CHECKIN"
        ? t.roles[role]
        : role;

  return (
    <>
      <Tag>{label}</Tag>
      {role === "ADMIN" ? (
        <Link href={`/dashboard/${event.id}/monitor`} className={buttonClass()}>
          <LayoutDashboard size={18} aria-hidden />
          {t.admin.backToEvent}
        </Link>
      ) : (
        <Button variant="quiet" isLoading={logout.isPending} onClick={() => logout.mutate(undefined)}>
          {logout.isPending ? null : <LogOut size={18} aria-hidden />}
          {t.staff.switchPin}
        </Button>
      )}
    </>
  );
}
