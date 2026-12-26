"use client";

import {
  addEventMemberSchema,
  can,
  eventTeamSchema,
  issuedPinSchema,
  memberRoleSchema,
  RBAC_MATRIX_CAPABILITIES,
  RBAC_MATRIX_ROLES,
  staffRoleSchema,
  type EventMember,
  type MemberRole,
  type StaffRole
} from "@tan-party/contracts";
import { Check, ChevronDown, Minus, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/admin/CopyButton";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { ErrorText, Panel, QueryGate } from "@/components/ui/Feedback";
import { Input, Select } from "@/components/ui/Field";
import { Cell, Row, Table } from "@/components/ui/Table";
import { Tag } from "@/components/ui/Tag";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";

export default function StaffPage() {
  const { t, loc } = useI18n();
  const { event, path } = useEvent();
  const canManageTeam = can(event.myRole, "event:manage_team");
  const permLabels: Record<(typeof RBAC_MATRIX_CAPABILITIES)[number], string> = {
    "event:view_admin": t.admin.perm_event_view_admin,
    "event:update_settings": t.admin.perm_event_update_settings,
    "event:manage_team": t.admin.perm_event_manage_team,
    "event:delete": t.admin.perm_event_delete,
    "event:view_summary": t.admin.perm_event_view_summary,
    "guests:import": t.admin.perm_guests_import,
    "guests:checkin": t.admin.perm_guests_checkin,
    "prizes:handover": t.admin.perm_prizes_handover,
    "stage:control": t.admin.perm_stage_control,
    "draw:manage": t.admin.perm_draw_manage,
    "games:manage": t.admin.perm_games_manage,
    "wall:moderate": t.admin.perm_wall_moderate,
    "songs:moderate": t.admin.perm_songs_moderate,
    "contest:entries_review": t.admin.perm_contest_entries_review
  };

  const team = useApi(`${path}/members`, eventTeamSchema);
  const [replacing, setReplacing] = useState<StaffRole | null>(null);
  const [revoking, setRevoking] = useState<StaffRole | null>(null);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [removing, setRemoving] = useState<EventMember | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const issue = useAction(
    async (role: StaffRole) => {
      const pin = issuedPinSchema.parse(await api("POST", `${path}/pins/${role}`, {}));
      setReplacing(null);
      return pin;
    },
    [path]
  );

  const revokePin = useAction(
    async (role: StaffRole) => {
      await api("DELETE", `${path}/pins/${role}`);
      setRevoking(null);
      toast(fill(t.admin.pinRevoked, { role: t.roles[role] }));
    },
    [path]
  );

  const changeRole = useAction(
    async ({ member, role }: { member: EventMember; role: MemberRole }) => {
      await api("PATCH", `${path}/members/${member.userId}`, { role });
      toast(fill(t.admin.memberRoleUpdated, { name: member.name }));
    },
    [`${path}/members`]
  );

  const removeMember = useAction(
    async (member: EventMember) => {
      await api("DELETE", `${path}/members/${member.userId}`);
      setRemoving(null);
      toast(fill(t.admin.memberRemoved, { name: member.name }));
    },
    [`${path}/members`]
  );

  return (
    <>
      <PageHead title={t.admin.staff} hint={t.admin.staffHint}>
        <CopyButton text={`${origin}/staff/${event.code}`} label={t.admin.copyStaffLink} />
      </PageHead>

      {/* Section 1: Account-based team members */}
      <Panel
        title={t.admin.teamMembers}
        action={
          canManageTeam ? (
            <Button variant="primary" onClick={() => setIsAddingMember(true)}>
              <Plus size={18} aria-hidden />
              {t.admin.addMember}
            </Button>
          ) : null
        }
      >
        <p className="text-ink-muted">
          {t.admin.teamMembersHint}
          {team.data && team.data.members.length === 0 ? ` · ${t.admin.noMembers}` : null}
        </p>
        <ErrorText error={changeRole.error ?? (removing ? null : removeMember.error)} />
        {!team.data ? (
          <QueryGate error={team.error} onRetry={() => void team.refetch()} />
        ) : (
          <Table
            head={[
              t.admin.name,
              t.login.email,
              t.admin.role,
              <span key="actions" className="sr-only">
                {t.admin.actions}
              </span>
            ]}
          >
            <Row>
              <Cell wide className="font-semibold">
                {team.data.owner.name}
              </Cell>
              <Cell wide className="font-mono text-ink-muted">
                {team.data.owner.email}
              </Cell>
              <Cell>
                <Tag tone="ok">{t.roles.OWNER}</Tag>
              </Cell>
              <Cell>{null}</Cell>
            </Row>
            {team.data.members.map((member) => (
              <Row key={member.userId}>
                <Cell wide className="font-semibold">
                  {member.name}
                </Cell>
                <Cell wide className="font-mono text-ink-muted">
                  {member.email}
                </Cell>
                <Cell>
                  {canManageTeam ? (
                    <div className="w-44">
                      <Select
                        label={t.admin.role}
                        hideLabel
                        value={member.role}
                        disabled={changeRole.isPending}
                        onChange={(change) =>
                          changeRole.mutate({
                            member,
                            role: memberRoleSchema.parse(change.target.value)
                          })
                        }
                        options={memberRoleSchema.options.map((role) => ({
                          value: role,
                          label: t.roles[role]
                        }))}
                      />
                    </div>
                  ) : (
                    <Tag>{t.roles[member.role]}</Tag>
                  )}
                </Cell>
                <Cell>
                  {canManageTeam ? (
                    <Button
                      variant="quiet"
                      className="px-0"
                      aria-label={fill(t.admin.removeMemberTitle, { name: member.name })}
                      disabled={removeMember.isPending}
                      onClick={() => setRemoving(member)}
                    >
                      <Trash2 size={18} aria-hidden />
                    </Button>
                  ) : null}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>

      {/* Section 2: Day-of scoped PINs */}
      <Panel title={t.event.staff}>
        {replacing ? null : <ErrorText error={issue.error ?? (revoking ? null : revokePin.error)} />}
        <Table
          head={[
            t.admin.role,
            t.admin.roleCan,
            "PIN",
            <span key="actions" className="sr-only">
              {t.admin.actions}
            </span>
          ]}
        >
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
                          url: `${origin}/staff/${event.code}`,
                          pin: issue.data.pin
                        })}
                      />
                    </div>
                  ) : (
                    <Tag tone={isActive ? "ok" : "warn"}>{isActive ? t.admin.pinOn : t.event.pinNone}</Tag>
                  )}
                </Cell>
                <Cell>
                  {canManageTeam ? (
                    <span className="inline-flex flex-wrap justify-end gap-2">
                      {isActive ? (
                        <Button
                          variant="quiet"
                          disabled={revokePin.isPending}
                          onClick={() => setRevoking(role)}
                        >
                          {t.admin.revokePin}
                        </Button>
                      ) : null}
                      <Button
                        disabled={issue.isPending}
                        onClick={() => (isActive ? setReplacing(role) : issue.mutate(role))}
                      >
                        {isActive ? t.event.replacePin : t.event.issuePin}
                      </Button>
                    </span>
                  ) : null}
                </Cell>
              </Row>
            );
          })}
        </Table>
      </Panel>

      {/* Section 3: Collapsible Role Permission Matrix */}
      <details className="group rounded-card border border-line bg-paper p-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          <span>{t.admin.rbacMatrix}</span>
          <ChevronDown
            size={18}
            aria-hidden
            className="shrink-0 text-ink-muted transition-transform duration-150 group-open:rotate-180"
          />
        </summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm text-ink-muted">{t.admin.rbacMatrixHint}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-wash text-left text-xs font-medium text-ink-muted">
                  <th className="px-3 py-2.5">{t.admin.permissionCol}</th>
                  {RBAC_MATRIX_ROLES.map((role) => (
                    <th key={role} className="px-3 py-2.5 text-center whitespace-nowrap">
                      {t.roles[role]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {RBAC_MATRIX_CAPABILITIES.map((perm) => (
                  <tr key={perm}>
                    <td className="px-3 py-2.5 font-medium">{permLabels[perm]}</td>
                    {RBAC_MATRIX_ROLES.map((role) => {
                      const allowed = can(role, perm);
                      return (
                        <td key={role} className="px-3 py-2.5 text-center">
                          {allowed ? (
                            <span className="inline-flex size-6 items-center justify-center rounded-full bg-ok-bg text-ok">
                              <Check size={14} aria-hidden />
                              <span className="sr-only">{t.admin.ready}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center text-ink-muted">
                              <Minus size={14} aria-hidden />
                              <span className="sr-only">{t.admin.notAllowed}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      {isAddingMember ? (
        <AddMemberDialog path={path} onClose={() => setIsAddingMember(false)} />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title={fill(t.admin.removeMemberTitle, { name: removing.name })}
          body={fill(t.admin.removeMemberBody, { name: removing.name })}
          confirmLabel={t.admin.removeMember}
          isLoading={removeMember.isPending}
          error={removeMember.error}
          onConfirm={() => removeMember.mutate(removing)}
          onClose={() => setRemoving(null)}
        />
      ) : null}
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
      {revoking ? (
        <ConfirmDialog
          title={fill(t.admin.revokePinTitle, { role: t.roles[revoking] })}
          body={t.admin.revokePinBody}
          confirmLabel={t.admin.revokePin}
          isLoading={revokePin.isPending}
          error={revokePin.error}
          onConfirm={() => revokePin.mutate(revoking)}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </>
  );
}

function AddMemberDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { t } = useI18n();
  const add = useAction(
    async (form: FormData) => {
      const input = addEventMemberSchema.parse({
        email: String(form.get("email") ?? ""),
        role: String(form.get("role") ?? "CO_ORGANIZER")
      });
      await api("POST", `${path}/members`, input);
      toast(fill(t.admin.memberAdded, { email: input.email }));
      onClose();
    },
    [`${path}/members`]
  );

  return (
    <Dialog
      title={t.admin.addMember}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" form="add-member" variant="primary" isLoading={add.isPending}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form
        id="add-member"
        onSubmit={(submit) => {
          submit.preventDefault();
          add.mutate(new FormData(submit.currentTarget));
        }}
        className="flex flex-col gap-4 pb-2"
      >
        <Input label={t.admin.memberEmail} name="email" type="email" required autoComplete="off" />
        <Select
          label={t.admin.role}
          name="role"
          defaultValue="CO_ORGANIZER"
          options={memberRoleSchema.options.map((role) => ({
            value: role,
            label: t.roles[role]
          }))}
        />
        <ErrorText error={add.error} />
      </form>
    </Dialog>
  );
}
