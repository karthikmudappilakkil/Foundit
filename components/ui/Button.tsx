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
      "inline-flex items-center justify-center font-semibold rounded-2xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99]";

    const sizeStyles = {
      sm: "py-2 px-3.5 text-xs",
      md: "py-3 px-5 text-sm",
      lg: "py-3.5 px-6 text-base shadow-sm",
    };

    const variantStyles = {
      primary:
        "bg-foundit-blue text-white hover:bg-foundit-blue-700 active:bg-foundit-blue-700 shadow-sm",
      secondary:
        "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900",
      outline:
        "bg-transparent border border-foundit-blue text-foundit-blue hover:bg-blue-50/50",
      ghost:
        "bg-transparent text-foundit-blue hover:bg-blue-50/50 font-medium",
      danger:
        "bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-700 shadow-sm",
    };

    const widthStyle = fullWidth ? "w-full" : "";

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${widthStyle} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
        ) : leftIcon ? (
          <span className="mr-2 flex-shrink-0">{leftIcon}</span>
        ) : null}

        <span>{children}</span>

        {!isLoading && rightIcon ? (
          <span className="ml-2 flex-shrink-0">{rightIcon}</span>
        ) : null}
      </button>
    );
  }
);

Button.displayName = "Button";
