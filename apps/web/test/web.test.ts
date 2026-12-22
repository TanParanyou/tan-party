import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import th from "../messages/th.json";
import { parseGuests } from "../src/lib/guest-csv";

const keys = (value: object, prefix = ""): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" && child !== null ? keys(child, `${prefix}${key}.`) : `${prefix}${key}`
  );

describe("messages", () => {
  it("has the same keys and placeholders in Thai and English", () => {
    expect(keys(en).sort()).toEqual(keys(th).sort());
    const placeholders = (messages: object) =>
      Object.values(messages).flatMap((section: object) =>
        Object.entries(section).map(([k, v]) => [k, JSON.stringify(v).match(/\{\w+\}/g)?.sort()])
      );
    expect(placeholders(en)).toEqual(placeholders(th));
  });
});

describe("guest CSV", () => {
  it("maps Thai headers in any order and handles quoted cells", () => {
    const { rows } = parseGuests('\uFEFFแผนก,ชื่อ,รหัส\r\n"HR, ไทย","เมย์ ""M""",E1\r\n');
    expect(rows).toEqual([{ name: 'เมย์ "M"', code: "E1", department: "HR, ไทย", tableNo: null }]);
  });
  it("reads headerless and pasted spreadsheet rows, reporting lines without a name", () => {
    expect(parseGuests("May\tE1\n\t E2").rows).toHaveLength(1);
    expect(parseGuests("name,code\nMay,E1\n,E2").skipped).toEqual([3]);
  });
});
