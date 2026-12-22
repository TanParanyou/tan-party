import { bingoCard, hasBingo, parseVideoId } from "@tan-party/contracts";
import { describe, expect, it } from "vitest";
import { detectAudioType } from "../src/application/utils/audio-type.js";
import { quizPoints, raceBoard } from "../src/application/game-rules.js";
import { maskProfanity } from "../src/domain/profanity.js";

describe("karaoke links", () => {
  it("reads the usual YouTube shapes and nothing else", () => {
    for (const url of [
      "dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ?t=3",
      "https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ",
      "youtube.com/shorts/dQw4w9WgXcQ"
    ]) {
      expect(parseVideoId(url)).toBe("dQw4w9WgXcQ");
    }
    for (const url of ["https://evil.example/watch?v=dQw4w9WgXcQ", "https://youtu.be/short", "hello"]) {
      expect(parseVideoId(url)).toBeNull();
    }
  });
});

describe("games", () => {
  it("deals a stable card with the right columns and detects lines", () => {
    const card = bingoCard("seed");
    expect(card).toEqual(bingoCard("seed"));
    expect(card).not.toEqual(bingoCard("other"));
    expect(card[12]).toBe(0);
    expect(new Set(card).size).toBe(25);
    card.forEach((n, i) => {
      if (i !== 12) expect(Math.floor((n - 1) / 15)).toBe(i % 5);
    });
    expect(hasBingo(card, card.slice(0, 4))).toBe(false);
    expect(hasBingo(card, card.slice(0, 5))).toBe(true);
    expect(hasBingo(card, [card[0] ?? 0, card[6] ?? 0, card[18] ?? 0, card[24] ?? 0])).toBe(true);
  });

  it("rewards speed only for right answers", () => {
    expect(quizPoints(true, 0, 10_000)).toBe(1000);
    expect(quizPoints(true, 10_000, 10_000)).toBe(500);
    expect(quizPoints(false, 0, 10_000)).toBe(0);
  });

  it("averages team scores so a big table has no head start", () => {
    const racer = (id: string, table: string | null, score: number) => ({ id, name: id, table, department: null, score });
    const racers = [racer("a", "1", 3), racer("b", "2", 5), racer("c", "1", 4), racer("d", null, 9)];
    expect(raceBoard(racers, "TABLE")).toEqual([
      { name: "2", score: 5 },
      { name: "1", score: 4 }
    ]);
    expect(raceBoard(racers, "SOLO")[0]).toEqual({ name: "d", score: 9 });
  });
});

describe("uploads and messages", () => {
  it("trusts audio bytes, not headers", () => {
    const bytes = (text: string) => new TextEncoder().encode(text.padEnd(12, "\0"));
    expect(detectAudioType(bytes("RIFF1234WAVE"))).toBe("audio/wav");
    expect(detectAudioType(bytes("ID3"))).toBe("audio/mpeg");
    expect(detectAudioType(bytes("<html>"))).toBeNull();
  });

  it("masks rude words", () => {
    expect(maskProfanity("oh SHIT ok")).toBe("oh **** ok");
  });
});
