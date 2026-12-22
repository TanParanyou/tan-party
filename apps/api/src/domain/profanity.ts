// shortcut: a small word list catches the obvious cases; moderators handle the rest
const WORDS = ["เหี้ย", "สัส", "ควย", "เย็ด", "ไอ้สัตว์", "fuck", "shit", "bitch", "asshole"];
const PATTERN = new RegExp(WORDS.join("|"), "giu");

export function maskProfanity(text: string): string {
  return text.replace(PATTERN, (word) => "*".repeat([...word].length));
}
