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

const mask = (word: string) => "*".repeat([...word].length);

export function maskProfanity(text: string): string {
  return text.replace(THAI_PATTERN, mask).replace(ENGLISH_PATTERN, mask);
}
