// Thai profanity matched directly because Thai text has no spaces between words.
const THAI_WORDS = [
  "เหี้ย",
  "เชี่ย",
  "สัส",
  "สัด",
  "ควย",
  "เย็ด",
  "หี",
  "แตด",
  "ดอกทอง",
  "อีดอก",
  "ไอ้สัตว์",
  "ไอ้สัส",
  "ไอ้เหี้ย",
  "ไอ้ควาย",
  "ไอ้หน้าหี",
  "หน้าหี",
  "ส้นตีน",
  "ตอแหล",
  "ระยำ",
  "จัญไร",
  "ชั่วช้า",
  "ชาติหมา",
  "พ่อง",
  "แม่ง",
  "มึง",
  "กู"
];

// English profanity matched with ASCII word boundaries to avoid false positives (e.g., "class", "passion").
const ENGLISH_WORDS = [
  "fuck",
  "fucking",
  "fucker",
  "motherfucker",
  "shit",
  "bullshit",
  "bitch",
  "asshole",
  "bastard",
  "dickhead",
  "cunt",
  "slut",
  "whore"
];

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Longest-first alternation ensures compound words mask as one run instead of partial fragments.
const THAI_PATTERN = new RegExp([...THAI_WORDS].sort((a, b) => b.length - a.length).map(escapeRegex).join("|"), "giu");
const ENGLISH_PATTERN = new RegExp(
  `(?<![a-z0-9])(?:${[...ENGLISH_WORDS].sort((a, b) => b.length - a.length).map(escapeRegex).join("|")})(?![a-z0-9])`,
  "giu"
);

const ASCII_WORD = /^[a-z0-9]+$/i;

const mask = (word: string) => "*".repeat([...word].length);

export function maskProfanity(text: string, extraWords: readonly string[] = []): string {
  let result = text.replace(THAI_PATTERN, mask).replace(ENGLISH_PATTERN, mask);
  if (extraWords.length === 0) return result;

  const unique = [...new Set(extraWords.map((word) => word.trim()).filter(Boolean))];
  if (unique.length === 0) return result;

  const ascii: string[] = [];
  const other: string[] = [];
  for (const word of unique) {
    if (ASCII_WORD.test(word)) ascii.push(word);
    else other.push(word);
  }

  if (other.length > 0) {
    const pattern = new RegExp([...other].sort((a, b) => b.length - a.length).map(escapeRegex).join("|"), "giu");
    result = result.replace(pattern, mask);
  }
  if (ascii.length > 0) {
    const pattern = new RegExp(
      `(?<![a-z0-9])(?:${[...ascii].sort((a, b) => b.length - a.length).map(escapeRegex).join("|")})(?![a-z0-9])`,
      "giu"
    );
    result = result.replace(pattern, mask);
  }
  return result;
}
