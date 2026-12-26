import { ChevronDown } from "lucide-react";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const CONTROL =
  "h-(--field) w-full rounded-field border border-line-strong bg-paper px-4 text-base text-carbon placeholder:text-ink-muted pointer-fine:text-sm";

function Labelled({
  id,
  label,
  hideLabel = false,
  className,
  children
}: {
  id: string;
  label: string;
  hideLabel?: boolean | undefined;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-bold"}>
        {label}
      </label>
      {children}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** For search boxes: the label is still read aloud. */
  hideLabel?: boolean;
  wrapperClassName?: string;
};

export function Input({ label, hideLabel, className, wrapperClassName, ...rest }: InputProps) {
  const id = useId();
  return (
    <Labelled id={id} label={label} hideLabel={hideLabel} className={wrapperClassName}>
      <input id={id} className={cn(CONTROL, className)} {...rest} />
    </Labelled>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  hideLabel?: boolean;
  options: { value: string; label: string }[];
};

export function Select({ label, hideLabel, options, ...rest }: SelectProps) {
  const id = useId();
  const seen = new Set<string>();
  const uniqueOptions = options.filter((option) => {
    if (seen.has(option.value)) return false;
    seen.add(option.value);
    return true;
  });
  return (
    <Labelled id={id} label={label} hideLabel={hideLabel}>
      <div className="relative">
        <select
          id={id}
          style={{ WebkitAppearance: "none", appearance: "none" }}
          className={cn(CONTROL, "appearance-none py-0 pr-11 leading-normal")}
          {...rest}
        >
          {uniqueOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink-muted" />
      </div>
    </Labelled>
  );
}

export function Checkbox({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm font-semibold">
      <input type="checkbox" className="size-5 shrink-0 accent-carbon" {...rest} />
      {label}
    </label>
  );
}

/** Exclusive choice shown as pills. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full border border-line bg-wash p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-(--seg) flex-1 rounded-full px-4 text-sm font-bold whitespace-nowrap",
            option.value === value && "bg-carbon text-paper"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
