"use client";

import { useEffect, useState } from "react";
import { DRAW_ANIMATION_MS, type DrawResult } from "@tan-party/contracts";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Props {
  draw: DrawResult;
  names: string[];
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
export function DrawAnimation({ draw, names }: Props) {
  const { t } = useI18n();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="flex h-full w-full items-center justify-center">
      <p role="status" className={reduced ? "text-[5cqw] font-bold" : "sr-only"}>
        {t.guest.drawing}
      </p>
      {reduced ? null : draw.animation === "WHEEL" ? (
        <Wheel draw={draw} names={names} />
      ) : draw.animation === "CARD" ? (
        <Cards count={draw.winners.length} />
      ) : (
        <Reels count={draw.winners.length} names={names} />
      )}
    </div>
  );
}

function Reels({ count, names }: { count: number; names: string[] }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), REEL_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div aria-hidden className={cn("grid w-full gap-[1.2cqw]", count > 4 && "grid-cols-2")}>
      {Array.from({ length: count }, (_, i) => (
        <p
          key={i}
          className={cn(
            "truncate rounded-[1.4cqw] bg-paper px-[2cqw] text-center leading-[1.6] font-bold text-carbon",
            count === 1 ? "text-[8cqw]" : "text-[3cqw]"
          )}
        >
          {names[(tick + i * 7) % names.length] ?? "?"}
        </p>
      ))}
    </div>
  );
}

function Cards({ count }: { count: number }) {
  return (
    <div aria-hidden className="flex flex-wrap items-center justify-center gap-[1.6cqw]">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{ animation: `flip 500ms ease-in-out ${i * 130}ms infinite alternate` }}
          className={cn(
            "flex items-center justify-center rounded-[1.4cqw] border-[0.3cqw] border-paper bg-accent font-display text-carbon",
            count === 1 ? "h-[28cqw] w-[20cqw] text-[14cqw]" : "h-[15cqw] w-[11cqw] text-[7cqw]"
          )}
        >
          ?
        </span>
      ))}
    </div>
  );
}

function Wheel({ draw, names }: Props) {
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
