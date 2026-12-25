"use client";

import { Copy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { t } = useI18n();
  return (
    <Button onClick={() => void navigator.clipboard.writeText(text).then(() => toast(t.common.copied))}>
      <Copy size={18} aria-hidden />
      {label}
    </Button>
  );
}
