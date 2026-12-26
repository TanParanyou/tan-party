"use client";

import {
  backdropPresetSchema,
  gameViewSchema,
  sceneSchema,
  staffRoleSchema,
  stageFxSchema,
  type GameView,
  type LogEntry
} from "@tan-party/contracts";
import { useEvent } from "@/components/admin/EventContext";
import { fill, useI18n } from "@/lib/i18n";

const TIME_FMT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const GAME_KINDS: GameView["kind"][] = gameViewSchema.options.map((option) => option.shape.kind.value);

export function EventLog() {
  const { t, loc } = useI18n();
  const { room } = useEvent();

  const describe = ({ kind, text, actor }: LogEntry): string => {
    const plain = typeof text === "string" ? text : loc(text);
    const scene = sceneSchema.safeParse(plain);
    const role = staffRoleSchema.safeParse(plain);
    const fx = stageFxSchema.safeParse(plain);
    const preset = backdropPresetSchema.safeParse(plain);
    const game = GAME_KINDS.find((one) => one === plain);
    const label =
      kind === "scene" && scene.success
        ? t.scene[scene.data]
        : kind === "staff_in" && role.success
          ? t.roles[role.data]
          : kind === "game" && game
            ? t.game[game]
            : kind === "fx" && fx.success
              ? t.fx[fx.data]
              : kind === "fx" && plain === "blackout_on"
                ? t.fx.blackoutOn
                : kind === "fx" && plain === "blackout_off"
                  ? t.fx.blackoutOff
                  : kind === "backdrop" && preset.success
                    ? t.backdrop[`preset_${preset.data}`]
                    : plain;
    const by = staffRoleSchema.safeParse(actor);
    return fill(t.admin[`log_${kind}`], { text: label, actor: by.success ? t.roles[by.data] : (actor ?? "") });
  };

  return (
    <section className="min-w-0 overflow-hidden rounded-card border border-line">
      <header className="flex min-h-11 items-center gap-2 border-b border-line bg-wash px-4">
        <h2 className="text-sm font-semibold">{t.admin.log}</h2>
      </header>
      {room.log.length === 0 ? (
        <p className="p-4 text-ink-muted">{t.admin.logEmpty}</p>
      ) : (
        // Focusable so the keyboard can scroll it
        <ol tabIndex={0} aria-label={t.admin.log} className="h-52 overflow-y-auto px-4 py-3 font-mono text-[0.8125rem] leading-relaxed">
          {room.log.map((entry) => (
            <li key={entry.id} className="flex gap-3">
              <time dateTime={new Date(entry.at).toISOString()} className="shrink-0 text-ink-muted">
                {TIME_FMT.format(entry.at)}
              </time>
              <span className="min-w-0 break-words">{describe(entry)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
