"use client";

import type { DrawResult, ThemePreset } from "@tan-party/contracts";
import { useEffect, useRef } from "react";
import { Confetti } from "@/components/stage/Confetti";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { prizePhotoUrl } from "@/lib/live";

/** Covers whatever tab the winner is on, at the second their name stops on the big screen. */
export function WinDialog({
  eventId,
  theme,
  draw,
  onClose
}: {
  eventId: string;
  theme: ThemePreset;
  draw: DrawResult;
  onClose: () => void;
}) {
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
      data-theme={theme}
      className="live on-dark @container h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-stage text-paper"
    >
      <Confetti />
      <div className="relative mx-auto flex min-h-full max-w-md flex-col items-center justify-center gap-5 px-6 py-10 text-center">
        <p className="animate-pop text-4xl leading-tight font-semibold">{t.guest.youWon}</p>
        {draw.photoId ? (
          <img
            src={prizePhotoUrl(eventId, draw.photoId)}
            alt=""
            className="max-h-64 rounded-card bg-paper object-contain"
          />
        ) : null}
        <p className="text-2xl font-semibold break-words">{loc(draw.prizeName)}</p>
        <p className="text-sm opacity-80">{t.guest.claim}</p>
        <Button autoFocus variant="outline" className="border-paper/40 bg-paper px-8 text-carbon" onClick={onClose}>
          {t.guest.gotIt}
        </Button>
      </div>
    </dialog>
  );
}
