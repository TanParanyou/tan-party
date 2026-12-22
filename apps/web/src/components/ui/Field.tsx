import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const CONTROL =
  "h-12 w-full rounded-[18px] border border-carbon bg-paper px-4 text-base text-carbon placeholder:text-ink-muted";

function Labelled({
  id,
  label,
  className,
  children
}: {
  id: string;
  label: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; wrapperClassName?: string };

export function Input({ label, className, wrapperClassName, ...rest }: InputProps) {
  const id = useId();
  return (
    <Labelled id={id} label={label} className={wrapperClassName}>
      <input id={id} className={cn(CONTROL, className)} {...rest} />
    </Labelled>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: { value: string; label: string }[];
};

export function Select({ label, options, ...rest }: SelectProps) {
  const id = useId();
  return (
    <Labelled id={id} label={label}>
      <select id={id} className={CONTROL} {...rest}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Labelled>
  );
}

export function Checkbox({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold">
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
    <div role="group" aria-label={label} className="flex rounded-full border border-carbon bg-paper p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-11 flex-1 rounded-full px-3 text-sm font-bold whitespace-nowrap",
            option.value === value && "bg-carbon text-paper"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
