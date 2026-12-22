"use client";

import type { PublicEvent } from "@tan-party/contracts";
import { useEffect, useState } from "react";
import { PostCard, useWall } from "@/components/live/Wall";
import { QrCode } from "@/components/QrCode";
import { useI18n } from "@/lib/i18n";

const PAGE_SIZE = 4;
const PAGE_MS = 8_000;

export function WallScene({
  event,
  hidden,
  joinUrl
}: {
  event: PublicEvent;
  hidden: boolean;
  joinUrl: string;
}) {
  const { t } = useI18n();
  const posts = useWall(event.id, "");
  const all = hidden ? [] : (posts.data ?? []);
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setPage((n) => n + 1), PAGE_MS);
    return () => clearInterval(timer);
  }, []);
  const start = (page % pages) * PAGE_SIZE;

  return (
    <div className="flex h-full flex-col gap-[1.5cqw] p-[2.5cqw]">
      <header className="flex shrink-0 items-center justify-between gap-[2cqw]">
        <h2 className="font-display text-[4cqw] leading-none text-ribbon">{t.wall.title}</h2>
        <div className="flex items-center gap-[1cqw] rounded-[1cqw] bg-paper p-[0.5cqw] pr-[1.2cqw] text-carbon">
          <QrCode value={joinUrl} label={t.stage.qrAlt} className="w-[7cqw]" />
          <p className="font-display text-[2.4cqw]">{event.code}</p>
        </div>
      </header>
      {all.length === 0 ? (
        <p className="m-auto text-[3.4cqw] font-bold">{t.wall.invite}</p>
      ) : (
        <ul className="grid min-h-0 flex-1 grid-cols-4 items-center gap-[1.4cqw]">
          {all.slice(start, start + PAGE_SIZE).map((post) => (
            <li
              key={post.id}
              className="flex max-h-full min-h-0 animate-pop flex-col overflow-hidden rounded-[1.4cqw] bg-paper text-[1.9cqw] text-carbon"
            >
              <PostCard eventId={event.id} post={post} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
