"use client";

import { useSyncExternalStore } from "react";
import { COLOR_MODE_KEY } from "./color-mode-script";

const MODES = ["light", "dark", "system"] as const;
export type ColorMode = (typeof MODES)[number];

const listeners = new Set<() => void>();
const read = (): ColorMode => MODES.find((mode) => mode === localStorage.getItem(COLOR_MODE_KEY)) ?? "light";
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)");

function apply(): void {
  const mode = read();
  const isDark = mode === "dark" || (mode === "system" && systemDark().matches);
  document.documentElement.dataset.mode = isDark ? "dark" : "light";
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  const system = systemDark();
  listeners.add(listener);
  system.addEventListener("change", apply);
  return () => {
    listeners.delete(listener);
    system.removeEventListener("change", apply);
  };
}

/** Light/Dark theme preference shared across all Minimal interactive surfaces. */
export function useColorMode(): { mode: ColorMode; next: () => void } {
  const mode = useSyncExternalStore<ColorMode>(subscribe, read, () => "light");
  const next = () => {
    const resolvedDark = document.documentElement.dataset.mode === "dark";
    localStorage.setItem(COLOR_MODE_KEY, resolvedDark ? "light" : "dark");
    apply();
  };
  return { mode, next };
}
