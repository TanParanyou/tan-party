import { describe, expect, it } from "vitest";
import {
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
