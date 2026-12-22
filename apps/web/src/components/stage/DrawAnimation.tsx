"use client";

import { useEffect, useState } from "react";
import { DRAW_ANIMATION_MS, type DrawResult } from "@tan-party/contracts";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Props {
  draw: DrawResult;
  names: string[];
  /** Winners already announced; in a batch they stop one after another. */
  revealed: number;
}

const REEL_TICK_MS = 90;
const WHEEL_SECTORS = 12;
const SECTOR_COLORS = [
  "var(--accent-primary)",
  "var(--accent-secondary)",
  "var(--accent-highlight)",
  "#ffffff"
];

/** The server has already picked the winners; this only builds suspense until they show. */
export function DrawAnimation({ draw, names, revealed }: Props) {
  const { t } = useI18n();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="flex h-full w-full items-center justify-center">
      <p role="status" className={reduced ? "text-[5cqw] font-bold" : "sr-only"}>
        {t.guest.drawing}
      </p>
      {reduced ? null : draw.animation === "WHEEL" && draw.winners.length === 1 ? (
        <Wheel draw={draw} names={names} />
      ) : draw.animation === "CARD" ? (
        <Cards draw={draw} revealed={revealed} />
      ) : (
        <Reels draw={draw} names={names} revealed={revealed} />
      )}
    </div>
  );
}

function Reels({ draw, names, revealed }: Props) {
  const count = draw.winners.length;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), REEL_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div aria-hidden className={cn("grid w-full gap-[1.2cqw]", count > 4 && "grid-cols-2")}>
      {draw.winners.map((winner, i) => (
        <p
          key={winner.id}
          className={cn(
            "truncate rounded-[1.4cqw] px-[2cqw] text-center leading-[1.6] font-bold text-carbon",
            i < revealed ? "animate-pop bg-accent" : "bg-paper",
            count === 1 ? "text-[8cqw]" : "text-[3cqw]"
          )}
        >
          {i < revealed ? winner.name : (names[(tick + i * 7) % names.length] ?? "?")}
        </p>
      ))}
    </div>
  );
}

function Cards({ draw, revealed }: Omit<Props, "names">) {
  const count = draw.winners.length;
  return (
    <div aria-hidden className="flex flex-wrap items-center justify-center gap-[1.6cqw]">
      {draw.winners.map((winner, i) => (
        <span
          // A new element for the opened card, so it plays its own flip
          key={`${winner.id}${i < revealed}`}
          style={{
            animation: i < revealed ? "flip 300ms ease-out" : `flip 500ms ease-in-out ${i * 130}ms infinite alternate`
          }}
          className={cn(
            "flex items-center justify-center overflow-hidden rounded-[1.4cqw] border-[0.3cqw] border-paper p-[0.6cqw] text-center text-carbon",
            count === 1 ? "h-[28cqw] w-[20cqw]" : "h-[15cqw] w-[15cqw]",
            i < revealed
              ? "bg-paper text-[1.9cqw] leading-[1.35] font-bold break-words"
              : cn("bg-accent font-display", count === 1 ? "text-[14cqw]" : "text-[7cqw]")
          )}
        >
          {i < revealed ? winner.name : "?"}
        </span>
      ))}
    </div>
  );
}

function Wheel({ draw, names }: Omit<Props, "revealed">) {
  const winner = draw.winners[0]?.name ?? "";
  const others = names.filter((name) => name !== winner);
  // Sector 0 is the winner, and the wheel stops with sector 0 under the pointer
  const sectors = Array.from({ length: WHEEL_SECTORS }, (_, i) =>
    i === 0 ? winner : (others[(i - 1) % Math.max(1, others.length)] ?? "?")
  );
  const [spun, setSpun] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setSpun(true)));
    return () => cancelAnimationFrame(frame);
  }, []);

  const half = Math.PI / WHEEL_SECTORS;
  const x = 100 * Math.sin(half);
  const y = -100 * Math.cos(half);
  return (
    <svg aria-hidden viewBox="-108 -116 216 224" className="h-full">
      <g
        style={{
          transform: `rotate(${spun ? 5 * 360 : 0}deg)`,
          transition: `transform ${DRAW_ANIMATION_MS - 400}ms cubic-bezier(0.12, 0.7, 0.1, 1)`
        }}
      >
        {sectors.map((name, i) => (
          <g key={i} transform={`rotate(${(i * 360) / WHEEL_SECTORS})`}>
            <path
              d={`M0 0L${-x} ${y}A100 100 0 0 1 ${x} ${y}Z`}
              fill={SECTOR_COLORS[i % SECTOR_COLORS.length]}
              stroke="#000"
            />
            <text transform="rotate(-90)" x="94" textAnchor="end" dominantBaseline="middle" fontSize="8" fontWeight="700">
              {name.length > 14 ? `${name.slice(0, 13)}…` : name}
            </text>
          </g>
        ))}
      </g>
      <circle r="10" fill="#000" />
      <path d="M-8 -114H8L0 -94Z" fill="var(--color-ember)" stroke="#000" />
    </svg>
  );
}
