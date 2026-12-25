import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "border-carbon bg-carbon text-paper in-[.admin]:not-disabled:hover:opacity-85",
  outline: "border-line-strong bg-paper text-carbon in-[.admin]:not-disabled:hover:bg-mist",
  accent: "bg-accent text-on-accent border-accent-line in-[.admin]:not-disabled:hover:opacity-85",
  quiet: "border-transparent bg-transparent text-carbon not-disabled:hover:bg-mist",
  ember: "bg-ember text-on-ember border-accent-line"
};

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClass = (variant: ButtonVariant = "outline", className?: string) =>
  cn(
    "inline-flex min-h-(--ctl) min-w-(--ctl) items-center justify-center gap-2 rounded-full border px-4 text-sm font-bold transition-transform duration-150 active:scale-95 [&_svg]:shrink-0 disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    className
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  isLoading?: boolean;
}

export function Button({
  variant,
  isLoading = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={buttonClass(variant, className)}
      {...rest}
    >
      {isLoading ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}
