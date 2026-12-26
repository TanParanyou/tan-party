"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { Button, type ButtonVariant } from "./Button";
import { ErrorText } from "./Feedback";

interface DialogProps {
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

// Ref-counted so nested dialogs do not unlock body scroll prematurely.
let bodyLockCount = 0;
let savedBodyOverflow = "";

function lockBodyScroll(): () => void {
  if (bodyLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyLockCount += 1;
  return () => {
    bodyLockCount = Math.max(0, bodyLockCount - 1);
    if (bodyLockCount === 0) {
      document.body.style.overflow = savedBodyOverflow;
    }
  };
}

/** Render it only while open. The native element supplies focus trapping, Esc and inert background. */
export function Dialog({ title, onClose, footer, children }: DialogProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const unlock = lockBodyScroll();
    const dialog = ref.current;
    dialog?.showModal();
    // showModal focuses the close button; a form should start at its first field
    dialog?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    return () => {
      dialog?.close();
      unlock();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-panel border border-line-strong bg-paper p-0 text-carbon backdrop:bg-scrim"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 p-4 pb-2">
          <h2 id={titleId} className="text-lg font-bold">
            {title}
          </h2>
          <Button onClick={onClose} aria-label={t.common.close} className="shrink-0 px-0">
            <X size={18} aria-hidden />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">{children}</div>
        {footer ? <footer className="flex shrink-0 justify-end gap-2 p-4">{footer}</footer> : null}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  body: string;
  confirmLabel: string;
  variant?: ButtonVariant;
  isLoading: boolean;
  confirmDisabled?: boolean;
  error?: Error | null;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  variant = "ember",
  isLoading,
  confirmDisabled = false,
  error,
  onConfirm,
  onClose,
  children
}: ConfirmProps) {
  const { t } = useI18n();
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button variant={variant} onClick={onConfirm} isLoading={isLoading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p>{body}</p>
        {children}
        <ErrorText error={error} />
      </div>
    </Dialog>
  );
}
