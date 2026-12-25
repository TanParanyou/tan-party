"use client";

import { issuedPinSchema, staffRoleSchema, type StaffRole } from "@tan-party/contracts";
import { useState } from "react";
import { CopyButton } from "@/components/admin/CopyButton";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { ErrorText } from "@/components/ui/Feedback";
import { Cell, Row, Table } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

export default function StaffPage() {
  const { t, loc } = useI18n();
  const { event, path } = useEvent();
  const [replacing, setReplacing] = useState<StaffRole | null>(null);
  const issue = useAction(
    async (role: StaffRole) => {
      const pin = issuedPinSchema.parse(await api("POST", `${path}/pins/${role}`, {}));
      setReplacing(null);
      return pin;
    },
    [path]
  );
  return (
    <>
      <PageHead title={t.admin.staff} hint={t.admin.staffHint}>
        <CopyButton text={`${window.location.origin}/staff/${event.code}`} label={t.admin.copyStaffLink} />
      </PageHead>
      {replacing ? null : <ErrorText error={issue.error} />}
      <Table head={[t.admin.role, t.admin.roleCan, "PIN", <span key="actions" className="sr-only">{t.admin.actions}</span>]}>
        {staffRoleSchema.options.map((role) => {
          const isActive = event.staffRoles.includes(role);
          return (
            <Row key={role}>
              <Cell wide className="font-semibold">
                {t.roles[role]}
              </Cell>
              <Cell wide className="text-ink-muted">
                {t.admin[`can_${role}`]}
              </Cell>
              <Cell>
                {issue.data?.role === role ? (
                  <div role="status" className="flex flex-col items-start gap-2">
                    <div>
                      <span className="block font-mono text-xl font-semibold tracking-widest">{issue.data.pin}</span>
                      <span className="text-ink-muted">{t.event.pinOnce}</span>
                    </div>
                    <CopyButton
                      label={t.admin.copyInvite}
                      text={fill(t.admin.pinShareText, {
                        event: loc(event.name),
                        role: t.roles[role],
                        url: `${window.location.origin}/staff/${event.code}`,
                        pin: issue.data.pin
                      })}
                    />
                  </div>
                ) : (
                  <Tag tone={isActive ? "ok" : "warn"}>{isActive ? t.admin.pinOn : t.event.pinNone}</Tag>
                )}
              </Cell>
              <Cell>
                <Button disabled={issue.isPending} onClick={() => (isActive ? setReplacing(role) : issue.mutate(role))}>
                  {isActive ? t.event.replacePin : t.event.issuePin}
                </Button>
              </Cell>
            </Row>
          );
        })}
      </Table>
      {replacing ? (
        <ConfirmDialog
          title={fill(t.event.replaceTitle, { role: t.roles[replacing] })}
          body={t.event.replaceBody}
          confirmLabel={t.event.replacePin}
          isLoading={issue.isPending}
          error={issue.error}
          onConfirm={() => issue.mutate(replacing)}
          onClose={() => setReplacing(null)}
        />
      ) : null}
    </>
  );
}
