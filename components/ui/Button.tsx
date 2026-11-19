import React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = "primary",
      size = "md",
      fullWidth = false,
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      className = "",
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]";

    const sizeStyles = {
      sm: "py-2 px-3.5 text-xs sm:text-sm font-semibold",
      md: "py-2.5 px-4 text-sm sm:text-base font-semibold",
      lg: "py-3.5 px-5 text-base font-bold",
    };

    const variantStyles = {
      primary:
        "bg-[#1A1A1A] text-white hover:bg-zinc-800 active:bg-black",
      secondary:
        "bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50 hover:border-zinc-300",
      outline:
        "bg-transparent border border-zinc-300 text-zinc-800 hover:bg-zinc-50",
      ghost:
        "bg-transparent text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100",
      danger:
        "bg-red-600 text-white hover:bg-red-700 active:bg-red-800",
    };

    const widthStyle = fullWidth ? "w-full" : "";
    const iconGap = size === "sm" ? "mr-1.5" : "mr-2";
    const rightIconGap = size === "sm" ? "ml-1.5" : "ml-2";

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${widthStyle} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className={`w-4 h-4 animate-spin ${iconGap} flex-shrink-0`} />
        ) : leftIcon ? (
          <span className={`${iconGap} flex-shrink-0 inline-flex items-center`}>{leftIcon}</span>
        ) : null}

        <span className="inline-flex items-center justify-center gap-1.5">{children}</span>

        {!isLoading && rightIcon ? (
          <span className={`${rightIconGap} flex-shrink-0 inline-flex items-center`}>{rightIcon}</span>
        ) : null}
      </button>
    );
  }
);

Button.displayName = "Button";
