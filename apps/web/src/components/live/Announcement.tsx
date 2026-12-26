"use client";

import type { Announcement, ClientMessage } from "@tan-party/contracts";
import { Megaphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Segmented } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { serverNow } from "@/lib/clock";
import { useI18n } from "@/lib/i18n";

const DURATIONS = ["0", "15", "30", "60"] as const;
type Duration = (typeof DURATIONS)[number];

/** Returns the announcement only while it has not expired according to the synced server clock. */
export function useActiveAnnouncement(announcement: Announcement | null | undefined): Announcement | null {
  const [expiredId, setExpiredId] = useState<string | null>(null);

  useEffect(() => {
    if (!announcement || announcement.expiresAt === null) return;
    const remaining = announcement.expiresAt - serverNow();
    if (remaining <= 0) {
      setExpiredId(announcement.id);
      return;
    }
    const timer = setTimeout(() => setExpiredId(announcement.id), remaining);
    return () => clearTimeout(timer);
  }, [announcement]);

  if (!announcement) return null;
  if (announcement.expiresAt !== null && (announcement.id === expiredId || announcement.expiresAt <= serverNow())) {
    return null;
  }
  return announcement;
}

export function AnnouncementButton({
  announcement,
  isLive,
  send
}: {
  announcement: Announcement | null | undefined;
  isLive: boolean;
  send: (message: ClientMessage) => boolean;
}) {
  const { t } = useI18n();
  const active = useActiveAnnouncement(announcement);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [duration, setDuration] = useState<Duration>("30");

  const openDialog = () => {
    setText(active?.text ?? "");
    setOpen(true);
  };

  return (
    <>
      <Button variant={active ? "primary" : "outline"} disabled={!isLive} onClick={openDialog}>
        <Megaphone size={18} aria-hidden />
        {t.announce.button}
      </Button>
      {active ? (
        <Button
          variant="quiet"
          aria-label={t.announce.clear}
          disabled={!isLive}
          onClick={() => {
            if (send({ type: "announce_clear" })) toast(t.announce.cleared);
          }}
        >
          <X size={18} aria-hidden />
          {t.announce.clear}
        </Button>
      ) : null}
      {open ? (
        <Dialog
          title={t.announce.title}
          onClose={() => setOpen(false)}
          footer={
            <>
              {active ? (
                <Button
                  variant="ember"
                  onClick={() => {
                    if (send({ type: "announce_clear" })) {
                      toast(t.announce.cleared);
                      setOpen(false);
                    }
                  }}
                >
                  {t.announce.clear}
                </Button>
              ) : null}
              <Button type="submit" form="announce-form" variant="primary" disabled={!text.trim() || !isLive}>
                <Megaphone size={18} aria-hidden />
                {t.announce.send}
              </Button>
            </>
          }
        >
          <form
            id="announce-form"
            onSubmit={(submit) => {
              submit.preventDefault();
              const trimmed = text.trim();
              if (!trimmed) return;
              if (send({ type: "announce", text: trimmed, seconds: Number(duration) })) {
                toast(t.announce.sent);
                setOpen(false);
              }
            }}
            className="flex flex-col gap-4 pb-2"
          >
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t.announce.message}
              <textarea
                value={text}
                maxLength={200}
                rows={3}
                required
                placeholder={t.announce.placeholder}
                onChange={(e) => setText(e.target.value)}
                className="w-full rounded-card border border-line-strong bg-paper p-3 text-base font-normal pointer-fine:text-sm"
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">{t.announce.duration}</span>
              <div className="overflow-x-auto">
                <Segmented
                  label={t.announce.duration}
                  value={duration}
                  onChange={setDuration}
                  options={DURATIONS.map((value) => ({
                    value,
                    label: value === "0" ? t.announce.pinned : `${value}s`
                  }))}
                />
              </div>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
