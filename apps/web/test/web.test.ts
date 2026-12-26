import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import th from "../messages/th.json";
import { arrivalsByDepartment, arrivalsByTime } from "../src/lib/arrivals";
import { eventStatus } from "../src/lib/event-status";
import { toCsv, zipFiles } from "../src/lib/export";
import { parseGuests } from "../src/lib/guest-csv";
import { mergePost, mergeSong } from "../src/lib/live";
import { parseQuizQuestions } from "../src/lib/quiz-csv";
import { readXlsx } from "../src/lib/xlsx";

/** An independent reader: names, the first corrupt file (none), and the first file's bytes. */
const ZIP_CHECK =
  "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); sys.stdout.reconfigure(encoding='utf-8'); print(z.namelist(), z.testzip(), list(z.read(z.namelist()[0])))";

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

/** Just enough of the zip format to stand in for an Excel file. */
function zip(files: Record<string, string>): ArrayBuffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(central, Buffer.from(name));
    offset += local.length + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...directory, end])).buffer;
}

describe("guest Excel file", () => {
  const workbook = zip({
    "xl/workbook.xml": '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml":
      "<sst><si><t>ชื่อ</t></si><si><t>รหัส</t></si><si><t>แผนก</t></si>" +
      "<si><r><t>เมย์ &amp; </t></r><r><t>\"M\"</t></r><rPh><t>x</t></rPh></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c>' +
      '<c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" s="1"/>' +
      '<c r="C2" t="inlineStr"><is><t>HR</t></is></c></row><row r="3"><c r="A3" t="str"><v>Bo</v></c>' +
      '<c r="B3"><v>1024</v></c></row></sheetData></worksheet>'
  });

  it("reads shared, inline and numeric cells and keeps empty columns in place", async () => {
    expect(parseGuests(await readXlsx(workbook)).rows).toEqual([
      { name: 'เมย์ & "M"', code: null, department: "HR", tableNo: null },
      { name: "Bo", code: "1024", department: null, tableNo: null }
    ]);
  });
  it("rejects a file that is not a workbook", async () => {
    await expect(readXlsx(new TextEncoder().encode("name,code").buffer)).rejects.toThrow();
  });
});

describe("exports", () => {
  it("neutralizes formulas and quotes cells in CSV", () => {
    expect(toCsv([["=1+1", 'a "b", c', -3]])).toBe('\uFEFF\'=1+1,"a ""b"", c",-3');
  });
  it("writes a zip whose files can be read back", async () => {
    const photos = zipFiles([
      { name: "001-เมย์.jpg", data: Uint8Array.of(1, 2, 3) },
      { name: "002-Bo.jpg", data: Uint8Array.of(4) }
    ]);
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "zip-")), "a.zip");
    fs.writeFileSync(file, Buffer.from(await photos.arrayBuffer()));
    expect(execFileSync("python3", ["-c", ZIP_CHECK, file], { encoding: "utf8" }).trim()).toBe(
      "['001-เมย์.jpg', '002-Bo.jpg'] None [1, 2, 3]"
    );
    fs.rmSync(path.dirname(file), { recursive: true });
  });
});

describe("live lists on a phone", () => {
  const song = { id: "a", videoId: "v", title: "A", singer: "x", duet: false, status: "QUEUED" as const, votes: 1, bump: 0, createdAt: 1 };
  it("re-sorts the queue and keeps what is personal", () => {
    const list = [{ ...song, voted: true, mine: true }, { ...song, id: "b", votes: 0, createdAt: 2, voted: false, mine: false }];
    const next = mergeSong(list, { ...song, id: "b", votes: 5, createdAt: 2 });
    expect(next.map(({ id, mine }) => [id, mine])).toEqual([["b", false], ["a", true]]);
    expect(mergeSong(next, { ...song, status: "PLAYING" })[0]).toMatchObject({ id: "a", voted: true });
  });
  it("puts a new post first and edits one in place", () => {
    const post = (id: string, text = "") => ({ id, name: "n", text, photoId: null, status: "APPROVED" as const });
    const list = mergePost([post("1")], post("2"));
    expect(mergePost(list, post("1", "x")).map(({ id, text }) => id + text)).toEqual(["2", "1x"]);
  });
});

describe("event status", () => {
  const now = new Date(2026, 11, 22, 23, 30);
  const status = (eventDate: string | null, isRehearsal = false) => eventStatus({ eventDate, isRehearsal }, now);

  it("compares calendar days on this device, not instants", () => {
    expect(status("2026-12-22")).toBe("today");
    expect(status("2026-12-23")).toBe("upcoming");
    expect(status("2026-12-21")).toBe("past");
    expect(status(null)).toBe("noDate");
    expect(status("2026-12-21", true)).toBe("rehearsal");
  });
});

describe("arrivals", () => {
  const guest = (department: string | null, checkedInAt: string | null) => ({ department, checkedInAt });

  it("counts the hour up to the last arrival in 10 minute slots", () => {
    const slots = arrivalsByTime([
      guest(null, "2026-12-29T11:01:00Z"),
      guest(null, "2026-12-29T11:09:59Z"),
      guest(null, "2026-12-29T11:30:00Z"),
      guest(null, "2026-12-29T09:00:00Z"),
      guest(null, null)
    ]);
    expect(slots.map(({ count }) => count)).toEqual([0, 0, 2, 0, 0, 1]);
    expect(slots.at(-1)?.at).toBe(Date.parse("2026-12-29T11:30:00Z"));
    expect(arrivalsByTime([guest(null, null)])).toEqual([]);
  });

  it("groups by department, biggest first, and keeps people without one", () => {
    const at = "2026-12-29T11:00:00Z";
    expect(arrivalsByDepartment([guest(null, at), guest("HR", at), guest("HR", null)])).toEqual([
      { department: "HR", arrived: 1, total: 2 },
      { department: null, arrived: 1, total: 1 }
    ]);
  });
});

describe("quiz CSV", () => {
  it("parses Thai and English headers, A-D and 1-4 answers, and skips invalid rows", () => {
    const csv =
      "คำถาม,ตัวเลือก1,ตัวเลือก2,ตัวเลือก3,ตัวเลือก4,เฉลย,วินาที\n" +
      '"2+2=?","3","4","5","6",B,15\n' +
      "Color?,Red,Blue,,,1,\n" +
      "Bad?,OnlyOne,,,,1,10\n";
    const { rows, skipped } = parseQuizQuestions(csv);
    expect(rows).toEqual([
      { question: "2+2=?", options: ["3", "4", "5", "6"], correct: 1, seconds: 15 },
      { question: "Color?", options: ["Red", "Blue"], correct: 0, seconds: 20 }
    ]);
    expect(skipped).toEqual([4]);
  });
});
