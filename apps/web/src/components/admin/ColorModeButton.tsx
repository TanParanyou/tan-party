"use client";

import { Moon, Sun, SunMoon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useColorMode } from "@/lib/color-mode";
import { useI18n } from "@/lib/i18n";

const ICONS = { light: Sun, dark: Moon, system: SunMoon };

export function ColorModeButton({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const { t } = useI18n();
  const { mode, next } = useColorMode();
  const Icon = ICONS[mode];
  const label = t.admin[`mode_${mode}`];
  return (
    <Button
      variant="quiet"
      {...(className === undefined ? {} : { className })}
      {...(showLabel ? {} : { "aria-label": label, title: label })}
      onClick={next}
    >
      <Icon size={18} aria-hidden />
      {showLabel ? label : null}
    </Button>
  );
}
