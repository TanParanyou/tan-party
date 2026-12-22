/**
 * Reads the first sheet of an .xlsx file as tab-separated text, which parseGuests already
 * understands. A workbook is a zip of XML files, and the browser can inflate those itself.
 */
const MAX_PART_BYTES = 20 * 1024 * 1024;

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    // A guest list is tiny; anything this large is not one
    if (size > MAX_PART_BYTES) throw new Error("xlsx too large");
    text += decoder.decode(value, { stream: true });
  }
}

/** Lists the zip's central directory and returns a function that reads one file from it. */
function openZip(buffer: ArrayBuffer): (name: string) => Promise<string | null> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");

  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const nameLength = view.getUint16(at + 28, true);
    entries.set(new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true)
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }

  return async (name) => {
    const entry = entries.get(name);
    if (!entry) return null;
    const start =
      entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
    const data = new Uint8Array(buffer, start, entry.size);
    return entry.method === 0 ? new TextDecoder().decode(data) : inflate(data);
  };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescapeXml = (text: string) =>
  text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, code: string) => {
    if (!code.startsWith("#")) return ENTITIES[code] ?? whole;
    const hex = code[1]?.toLowerCase() === "x";
    return String.fromCodePoint(Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10));
  });

/** Some writers prefix every element (`<x:row>`), so prefixes are dropped before matching. */
const plain = (xml: string) => xml.replace(/<(\/?)\w+:/g, "<$1");

const elements = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${tag}>)`, "g"))].map(
    (match) => ({ attributes: match[1] ?? "", body: match[2] ?? "" })
  );

const attribute = (attributes: string, name: string) =>
  attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];

/** The text of one shared or inline string, without the phonetic hints Excel adds for Asian text. */
const textOf = (xml: string) =>
  unescapeXml(
    elements(xml.replace(/<rPh[\s\S]*?<\/rPh>/g, ""), "t")
      .map((t) => t.body)
      .join("")
  );

function columnOf(reference: string): number {
  let column = 0;
  for (const letter of reference.replace(/\d+$/, "")) column = column * 26 + letter.charCodeAt(0) - 64;
  return column - 1;
}

export async function readXlsx(buffer: ArrayBuffer): Promise<string> {
  const read = openZip(buffer);
  const workbook = plain((await read("xl/workbook.xml")) ?? "");
  const first = workbook.match(/<sheet\s[^>]*?r:id="([^"]+)"/)?.[1];
  const rels = plain((await read("xl/_rels/workbook.xml.rels")) ?? "");
  const target = elements(rels, "Relationship").find((r) => attribute(r.attributes, "Id") === first);
  const path = target && attribute(target.attributes, "Target");
  if (!path) throw new Error("no sheet in workbook");
  const sheet = await read(path.startsWith("/") ? path.slice(1) : `xl/${path}`);
  if (sheet === null) throw new Error("sheet is missing");
  const shared = elements(plain((await read("xl/sharedStrings.xml")) ?? ""), "si").map((si) => textOf(si.body));

  return elements(plain(sheet), "row")
    .map((row) => {
      const cells: string[] = [];
      for (const cell of elements(row.body, "c")) {
        const type = attribute(cell.attributes, "t");
        const raw = elements(cell.body, "v")[0]?.body ?? "";
        const value =
          type === "s" ? (shared[Number(raw)] ?? "") : type === "inlineStr" ? textOf(cell.body) : unescapeXml(raw);
        const reference = attribute(cell.attributes, "r");
        cells[reference ? columnOf(reference) : cells.length] = value;
      }
      // Quoted so a tab, quote or line break inside a cell stays in that cell
      return Array.from(cells, (value = "") =>
        /["\t\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
      ).join("\t");
    })
    .join("\n");
}
