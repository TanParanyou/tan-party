import { z } from "zod";
import type { YouTubePort } from "../application/ports/live.js";

const oembedSchema = z.object({ title: z.string() });
const searchSchema = z.object({
  items: z.array(z.object({ id: z.object({ videoId: z.string() }), snippet: z.object({ title: z.string() }) }))
});

/** The API escapes titles for HTML; we render them as text. */
const unescape = (title: string) =>
  title
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

export function createYouTube(apiKey: string | undefined): YouTubePort {
  return {
    lookup: async (videoId) => {
      // oEmbed is free and refuses videos that are missing or not embeddable
      const url = new URL("https://www.youtube.com/oembed?format=json");
      url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
      const response = await fetch(url);
      if (!response.ok) return null;
      const parsed = oembedSchema.safeParse(await response.json().catch(() => null));
      return parsed.success ? { videoId, title: parsed.data.title } : null;
    },
    search: async (query) => {
      if (!apiKey) return null;
      const url = new URL("https://www.googleapis.com/youtube/v3/search");
      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoEmbeddable: "true",
        maxResults: "8",
        q: query
      }).toString();
      // In a header so the key never shows up in a logged URL
      const response = await fetch(url, { headers: { "x-goog-api-key": apiKey } });
      if (!response.ok) return null;
      const parsed = searchSchema.safeParse(await response.json().catch(() => null));
      return parsed.success
        ? parsed.data.items.map((item) => ({ videoId: item.id.videoId, title: unescape(item.snippet.title) }))
        : null;
    }
  };
}
