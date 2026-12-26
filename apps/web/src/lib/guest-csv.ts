import { guestImportRowSchema, type GuestImportRow } from "@tan-party/contracts";

type Field = keyof GuestImportRow;
const HEADERS: Record<Field, string[]> = {
  name: ["name", "ชื่อ", "ชื่อ-นามสกุล", "ชื่อ-สกุล", "ชื่อนามสกุล"],
  code: ["code", "รหัส", "รหัสพนักงาน", "employee id", "id"],
  department: ["department", "แผนก", "ฝ่าย"],
  tableNo: ["table", "โต๊ะ", "table no", "หมายเลขโต๊ะ"]
};
const FIELD_ORDER: Field[] = ["name", "code", "department", "tableNo"];

/** Excel on Thai Windows still saves CSV as windows-874. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-874").decode(bytes);
  }
}

/** RFC 4180 cells: quoted commas, quoted line breaks and doubled quotes. Tabs allow pasting from a sheet. */
export function parseCells(text: string): string[][] {
  const delimiter = text.split("\n", 1)[0]?.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? "";
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  rows.push([...row, cell]);
  return rows.filter((cells) => cells.some((value) => value.trim()));
}

/** `skipped` holds 1-based line numbers of rows without a usable name. */
export function parseGuests(text: string): { rows: GuestImportRow[]; skipped: number[] } {
  const cells = parseCells(text.replace(/^\uFEFF/, ""));
  const header = cells[0]?.map((value) =>
    FIELD_ORDER.find((field) => HEADERS[field].includes(value.trim().toLowerCase()))
  );
  const hasHeader = header?.includes("name") ?? false;
  const columns = hasHeader && header ? header : FIELD_ORDER;

  const rows: GuestImportRow[] = [];
  const skipped: number[] = [];
  cells.slice(hasHeader ? 1 : 0).forEach((values, index) => {
    const entry = Object.fromEntries(columns.flatMap((field, i) => (field ? [[field, values[i]]] : [])));
    const parsed = guestImportRowSchema.safeParse(entry);
    if (parsed.success) rows.push(parsed.data);
    else skipped.push(index + (hasHeader ? 2 : 1));
  });
  return { rows, skipped };
}
