"use client";

import { fill, useI18n } from "@/lib/i18n";
import { photoUrl } from "@/lib/photo";
import { cn } from "@/lib/utils";

interface EntryPhotoProps {
  eventId: string;
  entry: { name: string; photoId: string };
  className?: string;
}

export function EntryPhoto({ eventId, entry, className }: EntryPhotoProps) {
  const { t } = useI18n();
  return (
    // Private photo behind the session cookie, already resized on upload
    <img
      src={photoUrl(eventId, entry)}
      alt={fill(t.contest.photoOf, { name: entry.name })}
      loading="lazy"
      className={cn("aspect-[3/4] w-full bg-mist object-cover", className)}
    />
  );
}
