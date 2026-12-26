import { createQuizQuestionSchema, type CreateQuizQuestionInput } from "@tan-party/contracts";
import { parseCells } from "./guest-csv";

type QuizField = "question" | "option1" | "option2" | "option3" | "option4" | "correct" | "seconds";
const FIELD_ORDER: QuizField[] = ["question", "option1", "option2", "option3", "option4", "correct", "seconds"];
const HEADERS: Record<QuizField, string[]> = {
  question: ["question", "คำถาม", "q"],
  option1: ["option1", "option 1", "a", "ตัวเลือก1", "ตัวเลือก 1"],
  option2: ["option2", "option 2", "b", "ตัวเลือก2", "ตัวเลือก 2"],
  option3: ["option3", "option 3", "c", "ตัวเลือก3", "ตัวเลือก 3"],
  option4: ["option4", "option 4", "d", "ตัวเลือก4", "ตัวเลือก 4"],
  correct: ["correct", "answer", "เฉลย", "คำตอบ", "คำตอบที่ถูก"],
  seconds: ["seconds", "time", "เวลา", "วินาที"]
};

function parseCorrectIndex(raw: string): number {
  const value = raw.trim().toUpperCase();
  if (value === "A") return 0;
  if (value === "B") return 1;
  if (value === "C") return 2;
  if (value === "D") return 3;
  const num = Number(value);
  return Number.isInteger(num) ? num - 1 : -1;
}

function parseSeconds(raw: string | undefined): number {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return 20;
  const num = Math.trunc(Number(trimmed));
  if (!Number.isFinite(num)) return 20;
  return Math.max(5, Math.min(60, num));
}

/** `skipped` holds 1-based line numbers of rows that failed validation. */
export function parseQuizQuestions(text: string): { rows: CreateQuizQuestionInput[]; skipped: number[] } {
  const cells = parseCells(text.replace(/^\uFEFF/, ""));
  const header = cells[0]?.map((value) =>
    FIELD_ORDER.find((field) => HEADERS[field].includes(value.trim().toLowerCase()))
  );
  const hasHeader = header?.includes("question") ?? false;
  const columns = hasHeader && header ? header : FIELD_ORDER;

  const rows: CreateQuizQuestionInput[] = [];
  const skipped: number[] = [];
  cells.slice(hasHeader ? 1 : 0).forEach((values, index) => {
    const map = new Map<QuizField, string>();
    columns.forEach((field, i) => {
      if (field) map.set(field, (values[i] ?? "").trim());
    });
    const options = [
      map.get("option1") ?? "",
      map.get("option2") ?? "",
      map.get("option3") ?? "",
      map.get("option4") ?? ""
    ].filter(Boolean);
    const candidate = {
      question: map.get("question") ?? "",
      options,
      correct: parseCorrectIndex(map.get("correct") ?? ""),
      seconds: parseSeconds(map.get("seconds"))
    };
    const parsed = createQuizQuestionSchema.safeParse(candidate);
    if (parsed.success) rows.push(parsed.data);
    else skipped.push(index + (hasHeader ? 2 : 1));
  });
  return { rows, skipped };
}
