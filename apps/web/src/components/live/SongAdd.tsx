"use client";

import { parseVideoId, songSearchSchema, type RequestSongInput } from "@tan-party/contracts";
import { ExternalLink, Music, Search } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Checkbox, Input } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const isLink = (text: string) => /youtu\.?be/i.test(text) && parseVideoId(text) !== null;

/** One box: words search when the server has quota, and a pasted link is added straight away. */
export function SongAdd({
  eventId,
  forGuest,
  singerName = ""
}: {
  eventId: string;
  forGuest: boolean;
  singerName?: string;
}) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/songs`;
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [singer, setSinger] = useState(singerName);
  const [duet, setDuet] = useState(false);
  const search = useApi(`${path}/search?q=${encodeURIComponent(query)}`, songSearchSchema, {
    enabled: query.length >= 2
  });
  const add = useAction(
    async (input: RequestSongInput) => {
      await api("POST", path, input);
      setText("");
      setQuery("");
      toast(forGuest ? t.song.sent : t.song.added);
    },
    [path]
  );

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          if (isLink(text)) add.mutate({ url: text.trim(), singer, duet });
          else setQuery(text.trim());
        }}
        className="flex items-end gap-2"
      >
        <Input
          label={t.song.search}
          placeholder={t.song.searchPlaceholder}
          type="search"
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          wrapperClassName="flex-1"
        />
        {isLink(text) ? (
          <Button type="submit" variant="primary" className="h-(--field)" isLoading={add.isPending}>
            {t.song.request}
          </Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            aria-label={t.song.search}
            className="h-(--field) min-w-(--field) px-0"
            isLoading={search.isFetching}
          >
            {search.isFetching ? null : <Search size={18} aria-hidden />}
          </Button>
        )}
      </form>
      <Input label={t.song.singer} value={singer} maxLength={120} onChange={(e) => setSinger(e.target.value)} />
      <Checkbox label={t.song.duet} checked={duet} onChange={(e) => setDuet(e.target.checked)} />
      <ErrorText error={search.error} />
      {search.data && !search.data.available ? (
        <p role="status" className="text-sm font-bold">
          {t.song.noSearch}
        </p>
      ) : null}
      {search.data?.results.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
          {search.data.results.map((video) => (
            <li key={video.videoId} className="flex items-center justify-between gap-3 p-3">
              <span className="min-w-0 text-sm font-bold break-words">{video.title}</span>
              <Button disabled={add.isPending} onClick={() => add.mutate({ url: video.videoId, singer, duet })}>
                <Music size={18} aria-hidden />
                {t.song.pick}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {query && search.data && !search.data.available ? (
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} karaoke`)}`}
          target="_blank"
          rel="noreferrer"
          className={buttonClass("outline", "self-start")}
        >
          <ExternalLink size={18} aria-hidden />
          {t.song.openYouTube}
        </a>
      ) : null}
      <ErrorText error={add.error} />
    </div>
  );
}
