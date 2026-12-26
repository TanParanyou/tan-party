import { describe, expect, it } from "vitest";
import {
  can,
  canAny,
  clientMessageSchema,
  createPrizeSchema,
  eventCodeSchema,
  guestImportRowSchema
} from "../src/index.js";

describe("contracts", () => {
  it("normalizes event codes typed in lower case", () => {
    expect(eventCodeSchema.parse(" abc123 ")).toBe("ABC123");
    expect(eventCodeSchema.safeParse("ABC").success).toBe(false);
  });

  it("turns blank optional guest columns into null", () => {
    expect(guestImportRowSchema.parse({ name: " May ", code: "", department: " " })).toEqual({
      name: "May",
      code: null,
      department: null,
      tableNo: null
    });
  });

  it("requires a department when the prize pool is one department", () => {
    const prize = { name: { th: "ทีวี", en: "TV" }, quantity: 1, pool: "DEPARTMENT" };
    expect(createPrizeSchema.safeParse(prize).success).toBe(false);
    expect(createPrizeSchema.safeParse({ ...prize, department: "HR" }).success).toBe(true);
  });

  it("rejects unknown realtime messages and out-of-range volume", () => {
    expect(clientMessageSchema.safeParse({ type: "nope" }).success).toBe(false);
    expect(
      clientMessageSchema.safeParse({ type: "soundboard_trigger", sfxId: "airhorn", volume: 2 })
        .success
    ).toBe(false);
  });
});

describe("RBAC permissions", () => {
  it("grants owners full event management except guest participation", () => {
    expect(can("OWNER", "event:manage_team")).toBe(true);
    expect(can("OWNER", "event:delete")).toBe(true);
    expect(can("OWNER", "draw:manage")).toBe(true);
    expect(can("OWNER", "guest:participate")).toBe(false);
  });

  it("lets co-organizers run events without managing team or deleting events", () => {
    expect(can("CO_ORGANIZER", "event:view_admin")).toBe(true);
    expect(can("CO_ORGANIZER", "guests:import")).toBe(true);
    expect(can("CO_ORGANIZER", "event:view_summary")).toBe(true);
    expect(can("CO_ORGANIZER", "event:manage_team")).toBe(false);
    expect(can("CO_ORGANIZER", "event:delete")).toBe(false);
  });

  it("scopes day-of crew and guests strictly to their responsibilities", () => {
    expect(can("MC", "stage:control")).toBe(true);
    expect(can("MC", "draw:manage")).toBe(true);
    expect(can("MC", "guests:checkin")).toBe(false);

    expect(can("MODERATOR", "wall:moderate")).toBe(true);
    expect(can("MODERATOR", "songs:moderate")).toBe(true);
    expect(can("MODERATOR", "stage:control")).toBe(false);

    expect(can("CHECKIN", "guests:checkin")).toBe(true);
    expect(can("CHECKIN", "prizes:handover")).toBe(true);
    expect(can("CHECKIN", "draw:manage")).toBe(false);
    expect(can("CHECKIN", "wall:moderate")).toBe(false);

    expect(can("GUEST", "guest:participate")).toBe(true);
    expect(canAny("GUEST", ["stage:control", "wall:moderate", "guests:checkin"])).toBe(false);
  });
});
