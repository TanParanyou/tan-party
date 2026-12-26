import { z } from "zod";

/** PIN-issuable day-of crew roles (no organizer account required). */
export const staffRoleSchema = z.enum(["MC", "MODERATOR", "CHECKIN"]);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/** Account-based team roles that an event owner can invite by email. */
export const memberRoleSchema = z.enum(["CO_ORGANIZER", "MC", "MODERATOR", "CHECKIN"]);
export type MemberRole = z.infer<typeof memberRoleSchema>;

/** Every role that can act inside a single event. */
export const eventRoleSchema = z.enum(["OWNER", "CO_ORGANIZER", "MC", "MODERATOR", "CHECKIN", "GUEST"]);
export type EventRole = z.infer<typeof eventRoleSchema>;

export const PERMISSIONS = [
  "event:view_admin",
  "event:update_settings",
  "event:manage_team",
  "event:clone",
  "event:delete",
  "event:view_summary",
  "guests:read",
  "guests:import",
  "guests:create",
  "guests:update",
  "guests:delete",
  "guests:checkin",
  "guests:reset_device",
  "stage:view",
  "stage:control",
  "show:read",
  "show:manage",
  "sounds:read",
  "sounds:manage",
  "games:manage",
  "draw:manage",
  "prizes:handover",
  "contest:read",
  "contest:entries_read",
  "contest:entries_upload",
  "contest:entries_review",
  "contest:manage",
  "wall:moderate",
  "songs:moderate",
  "guest:participate"
] as const;

export const permissionSchema = z.enum(PERMISSIONS);
export type Permission = z.infer<typeof permissionSchema>;

const OWNER_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter((p) => p !== "guest:participate");
const CO_ORGANIZER_PERMISSIONS: readonly Permission[] = OWNER_PERMISSIONS.filter(
  (p) => p !== "event:manage_team" && p !== "event:delete"
);

export const ROLE_PERMISSIONS: Record<EventRole, readonly Permission[]> = {
  OWNER: OWNER_PERMISSIONS,
  CO_ORGANIZER: CO_ORGANIZER_PERMISSIONS,
  MC: [
    "stage:view",
    "stage:control",
    "show:read",
    "show:manage",
    "sounds:read",
    "sounds:manage",
    "games:manage",
    "draw:manage",
    "prizes:handover",
    "contest:read",
    "contest:entries_read",
    "contest:entries_upload",
    "contest:entries_review",
    "contest:manage",
    "wall:moderate",
    "songs:moderate"
  ],
  MODERATOR: [
    "stage:view",
    "show:read",
    "sounds:read",
    "contest:read",
    "contest:entries_read",
    "contest:entries_upload",
    "contest:entries_review",
    "wall:moderate",
    "songs:moderate"
  ],
  CHECKIN: [
    "stage:view",
    "show:read",
    "sounds:read",
    "guests:read",
    "guests:create",
    "guests:update",
    "guests:checkin",
    "guests:reset_device",
    "prizes:handover",
    "contest:read",
    "contest:entries_read",
    "contest:entries_upload"
  ],
  GUEST: ["show:read", "contest:read", "guest:participate"]
};

const ROLE_PERMISSION_SETS: Record<EventRole, ReadonlySet<Permission>> = {
  OWNER: new Set(ROLE_PERMISSIONS.OWNER),
  CO_ORGANIZER: new Set(ROLE_PERMISSIONS.CO_ORGANIZER),
  MC: new Set(ROLE_PERMISSIONS.MC),
  MODERATOR: new Set(ROLE_PERMISSIONS.MODERATOR),
  CHECKIN: new Set(ROLE_PERMISSIONS.CHECKIN),
  GUEST: new Set(ROLE_PERMISSIONS.GUEST)
};

export function can(role: EventRole, permission: Permission): boolean {
  return ROLE_PERMISSION_SETS[role].has(permission);
}

export function canAny(role: EventRole, permissions: readonly Permission[]): boolean {
  const set = ROLE_PERMISSION_SETS[role];
  return permissions.some((permission) => set.has(permission));
}

export function permissionsOf(role: EventRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

/** Curated roles and capabilities displayed in the admin RBAC matrix table. */
export const RBAC_MATRIX_ROLES = ["OWNER", "CO_ORGANIZER", "MC", "MODERATOR", "CHECKIN"] as const;
export const RBAC_MATRIX_CAPABILITIES = [
  "event:view_admin",
  "event:update_settings",
  "event:manage_team",
  "event:delete",
  "event:view_summary",
  "guests:import",
  "guests:checkin",
  "prizes:handover",
  "stage:control",
  "draw:manage",
  "games:manage",
  "wall:moderate",
  "songs:moderate",
  "contest:entries_review"
] as const satisfies readonly Permission[];

/* ---------- Event team member DTOs ---------- */

export const eventOwnerSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string()
});

export const eventMemberSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: memberRoleSchema,
  addedBy: z.string(),
  createdAt: z.string()
});
export type EventMember = z.infer<typeof eventMemberSchema>;

export const eventTeamSchema = z.object({
  owner: eventOwnerSchema,
  members: z.array(eventMemberSchema)
});
export type EventTeam = z.infer<typeof eventTeamSchema>;

export const addEventMemberSchema = z.object({
  email: z.string().trim().email(),
  role: memberRoleSchema
});
export type AddEventMemberInput = z.infer<typeof addEventMemberSchema>;

export const updateEventMemberSchema = z.object({
  role: memberRoleSchema
});
export type UpdateEventMemberInput = z.infer<typeof updateEventMemberSchema>;
