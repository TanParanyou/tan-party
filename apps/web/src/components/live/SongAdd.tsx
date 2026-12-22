"use client";

import { songSearchSchema, type RequestSongInput } from "@tan-party/contracts";
import { ExternalLink, Music, Search } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Checkbox, Input } from "@/components/ui/Field";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

/** Search when the server has quota; pasting a link always works. */
export function SongAdd({ eventId, forGuest }: { eventId: string; forGuest: boolean }) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/songs`;
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [url, setUrl] = useState("");
  const [singer, setSinger] = useState("");
  const [duet, setDuet] = useState(false);
  const search = useApi(`${path}/search?q=${encodeURIComponent(query)}`, songSearchSchema, {
    enabled: query.length >= 2
  });
  const add = useAction(
    async (input: RequestSongInput) => {
      await api("POST", path, input);
      setUrl("");
    },
    [path]
  );

  return (
    <div className="flex flex-col gap-3">
      <Input label={t.song.singer} value={singer} maxLength={120} onChange={(e) => setSinger(e.target.value)} />
      <Checkbox label={t.song.duet} checked={duet} onChange={(e) => setDuet(e.target.checked)} />
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          setQuery(text.trim());
        }}
        className="flex items-end gap-2"
      >
        <Input label={t.song.search} type="search" value={text} onChange={(e) => setText(e.target.value)} wrapperClassName="flex-1" />
        <Button type="submit" aria-label={t.song.search} className="h-12 px-0 min-w-12" isLoading={search.isFetching}>
          {search.isFetching ? null : <Search size={18} aria-hidden />}
        </Button>
      </form>
      <ErrorText error={search.error} />
      {search.data && !search.data.available ? (
        <p role="status" className="text-sm font-bold">
          {t.song.noSearch}
        </p>
      ) : null}
      {search.data?.results.length ? (
        <ul className="flex flex-col divide-y divide-carbon/20 rounded-[18px] border border-carbon">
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
      <form
        onSubmit={(submit) => {
          submit.preventDefault();
          add.mutate({ url, singer, duet });
        }}
        className="flex flex-col gap-3"
      >
        <Input label={t.song.link} inputMode="url" value={url} maxLength={300} required onChange={(e) => setUrl(e.target.value)} />
        <Button type="submit" variant="accent" isLoading={add.isPending}>
          {t.song.request}
        </Button>
      </form>
      <ErrorText error={add.error} />
      {add.isSuccess ? (
        <p role="status" className="text-sm font-bold">
          {forGuest ? t.song.sent : t.song.added}
        </p>
      ) : null}
    </div>
  );
}
