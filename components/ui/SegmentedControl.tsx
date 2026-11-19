"use client";

import React from "react";

export interface SegmentOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: "sm" | "md";
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  className = "",
  size = "md",
}: SegmentedControlProps<T>) {
  const padSize = size === "sm" ? "p-1" : "p-1.5";
  const btnPad = size === "sm" ? "py-1.5 px-3 text-xs sm:text-sm" : "py-2.5 px-4 text-xs sm:text-sm";

  return (
    <div
      role="tablist"
      className={`grid w-full bg-zinc-100 rounded-2xl ${padSize} border border-zinc-200/80 shadow-subtle ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const isSelected = option.id === value;
        return (
          <button
            key={option.id}
            role="tab"
            type="button"
            aria-selected={isSelected}
            onClick={() => onChange(option.id)}
            className={`flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${btnPad} ${
              isSelected
                ? "bg-white text-zinc-900 shadow-subtle"
                : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/50"
            }`}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                  isSelected
                    ? "bg-[#1A1A1A] text-white"
                    : "bg-zinc-200 text-zinc-700"
                }`}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
