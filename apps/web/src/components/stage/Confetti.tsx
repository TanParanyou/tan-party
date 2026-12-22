import { cn } from "@/lib/utils";

const CONFETTI_COLORS = ["bg-accent", "bg-accent-2", "bg-highlight", "bg-ribbon"];

export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className={cn(
            "absolute top-0 h-[1.8cqw] w-[1.1cqw] border-[0.1cqw] border-carbon",
            CONFETTI_COLORS[i % CONFETTI_COLORS.length]
          )}
          style={{
            left: `${(i * 37) % 100}%`,
            animation: `confetti ${2.4 + (i % 5) * 0.4}s linear ${(i % 9) * 0.15}s both`
          }}
        />
      ))}
    </div>
  );
}
