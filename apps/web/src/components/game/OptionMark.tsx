import { Circle, Diamond, Square, Triangle } from "lucide-react";

/** The same shape and colour on the big screen and the phone, so nobody has to match text. */
const MARKS = [
  { Icon: Triangle, className: "bg-sunburst" },
  { Icon: Diamond, className: "bg-mint" },
  { Icon: Circle, className: "bg-lavender" },
  { Icon: Square, className: "bg-paper" }
] as const;

export const optionColor = (index: number): string => MARKS[index % MARKS.length]?.className ?? "bg-paper";

export function OptionMark({ index }: { index: number }) {
  const Icon = MARKS[index % MARKS.length]?.Icon ?? Square;
  return <Icon aria-hidden className="size-[1.1em] shrink-0 fill-carbon" />;
}
