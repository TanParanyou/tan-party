import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-carbon text-paper",
  outline: "bg-paper text-carbon",
  accent: "bg-accent text-carbon",
  ember: "bg-ember text-carbon"
};

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClass = (variant: ButtonVariant = "outline", className?: string) =>
  cn(
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-carbon px-4 text-sm font-bold transition-transform duration-150 active:scale-95 [&_svg]:shrink-0 disabled:cursor-not-allowed disabled:opacity-50",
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
