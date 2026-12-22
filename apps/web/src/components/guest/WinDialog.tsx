"use client";

import type { DrawResult } from "@tan-party/contracts";
import { useEffect, useRef } from "react";
import { Confetti } from "@/components/stage/Confetti";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { prizePhotoUrl } from "@/lib/live";

/** Covers whatever tab the winner is on, at the second their name stops on the big screen. */
export function WinDialog({ eventId, draw, onClose }: { eventId: string; draw: DrawResult; onClose: () => void }) {
  const { t, loc } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    navigator.vibrate?.([200, 100, 200, 100, 600]);
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-label={t.guest.youWon}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="@container h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-accent text-carbon"
    >
      <Confetti />
      <div className="relative mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-5 px-6 py-10 text-center">
        <p className="animate-pop text-5xl leading-tight font-bold">{t.guest.youWon}</p>
        {draw.photoId ? (
          <img
            src={prizePhotoUrl(eventId, draw.photoId)}
            alt=""
            className="max-h-64 rounded-[20px] border border-carbon bg-paper object-contain"
          />
        ) : null}
        <p className="text-2xl font-bold break-words">{loc(draw.prizeName)}</p>
        <p>{t.guest.claim}</p>
        <Button autoFocus variant="primary" className="min-h-14 px-8 text-base" onClick={onClose}>
          {t.guest.gotIt}
        </Button>
      </div>
    </dialog>
  );
}
