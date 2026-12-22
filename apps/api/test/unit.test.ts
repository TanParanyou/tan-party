import { describe, expect, it } from "vitest";
import { z } from "zod";
import { applyClientMessage, applyDraw, INITIAL_ROOM_STATE } from "../src/application/room-reducer.js";
import { randomInt, signToken, verifyToken } from "../src/application/utils/crypto.js";
import { podiumSteps } from "../src/domain/podium.js";
import { freeSlots, pickRandom } from "../src/domain/draw.js";

describe("draw rules", () => {
  it("picks distinct items and never more than exist", () => {
    expect(new Set(pickRandom([1, 2, 3, 4, 5], 5, randomInt)).size).toBe(5);
    expect(pickRandom([1], 3, randomInt)).toEqual([1]);
  });
  it("reuses the unit freed by a forfeit", () => {
    expect(freeSlots(4, [1, 3])).toEqual([2, 4]);
  });
});

describe("podium", () => {
  const steps = (...votes: number[]) =>
    podiumSteps(votes.map((v) => ({ votes: v }))).map((group) => group.map((e) => e.rank));
  it("announces third to first, ties together, ignoring zero votes", () => {
    expect(steps(5, 4, 3, 2)).toEqual([[3], [2], [1]]);
    expect(steps(5, 4, 3, 3)).toEqual([[3, 3], [2], [1]]);
    expect(steps(5, 5, 1, 0)).toEqual([[3], [1, 1]]);
    expect(steps(2, 0)).toEqual([[1]]);
    expect(steps(0)).toEqual([]);
  });
});

describe("signed tokens", () => {
  const schema = z.object({ kind: z.literal("x") });
  it("accepts its own token and rejects tampering, other secrets and expiry", async () => {
    const token = await signToken("s1", { kind: "x" }, 60);
    expect(await verifyToken("s1", token, schema)).toEqual({ kind: "x" });
    expect(await verifyToken("s2", token, schema)).toBeNull();
    expect(await verifyToken("s1", `a${token}`, schema)).toBeNull();
    expect(await verifyToken("s1", await signToken("s1", { kind: "x" }, -1), schema)).toBeNull();
    expect(await verifyToken("s1", await signToken("s1", { kind: "y" }, 60), schema)).toBeNull();
  });
});

describe("room", () => {
  const draw = {
    id: "d",
    prizeId: "p",
    prizeName: { th: "ทีวี", en: "TV" },
    animation: "SLOT" as const,
    winners: []
  };
  it("lets only the control role change the stage", () => {
    for (const role of ["GUEST", "STAGE", "STAFF"] as const) {
      const outcome = applyClientMessage(INITIAL_ROOM_STATE, role, { type: "scene_change", scene: "draw" });
      expect(outcome.state).toBe(INITIAL_ROOM_STATE);
      expect(outcome.toSender).toEqual({ type: "error", code: "FORBIDDEN" });
    }
  });
  it("moves to the draw scene on a draw and clears winners for the next prize", () => {
    const state = applyDraw(INITIAL_ROOM_STATE, draw);
    expect(state.scene).toBe("draw");
    const next = { id: "q", name: draw.prizeName, animation: "CARD" as const };
    expect(applyClientMessage(state, "CONTROL", { type: "prize_select", prize: next }).state.draw).toBeNull();
  });
});
