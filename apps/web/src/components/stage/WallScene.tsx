"use client";

import type { PublicEvent } from "@tan-party/contracts";
import { useEffect, useState } from "react";
import { PostCard, useWall } from "@/components/live/Wall";
import { useI18n } from "@/lib/i18n";

const PAGE_SIZE = 4;
const PAGE_MS = 8_000;

export function WallScene({ event, hidden }: { event: PublicEvent; hidden: boolean }) {
  const { t } = useI18n();
  const posts = useWall(event.id, "");
  const all = hidden ? [] : (posts.data ?? []);
  const newest = all[0]?.id;
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const [page, setPage] = useState(0);
  // A new post jumps to the first page at once, and gets a full turn there
  useEffect(() => {
    setPage(0);
    const timer = setInterval(() => setPage((n) => n + 1), PAGE_MS);
    return () => clearInterval(timer);
  }, [newest]);
  const start = (page % pages) * PAGE_SIZE;

  if (all.length === 0) return <p className="m-auto text-[3.4cqw] font-bold">{t.wall.first}</p>;
  return (
    <ul className="grid min-h-0 w-full flex-1 grid-cols-4 items-center gap-[1.4cqw]">
      {all.slice(start, start + PAGE_SIZE).map((post) => (
        <li
          key={post.id}
          className="flex max-h-full min-h-0 animate-pop flex-col overflow-hidden rounded-[1.4cqw] bg-paper text-[1.9cqw] text-carbon"
        >
          <PostCard eventId={event.id} post={post} />
        </li>
      ))}
    </ul>
  );
}
