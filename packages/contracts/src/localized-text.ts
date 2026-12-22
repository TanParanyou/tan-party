import { z } from "zod";

export const supportedLocaleSchema = z.enum(["th", "en"]);
export type SupportedLocale = z.infer<typeof supportedLocaleSchema>;

export const localizedTextSchema = z.object({
  th: z.string().trim().min(1).max(120),
  en: z.string().trim().min(1).max(120)
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/** Single-input forms fill both locales so stored records always satisfy LocalizedText. */
export function createLocalizedTextFromSingleInput(text: string): LocalizedText {
  const normalized = text.trim();
  return { th: normalized, en: normalized };
}
