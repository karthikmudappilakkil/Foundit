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
  const padSize = size === "sm" ? "p-0.5" : "p-1";
  const btnPad = size === "sm" ? "py-1 px-3 text-xs" : "py-2 px-4 text-xs sm:text-sm";

  return (
    <div
      role="tablist"
      className={`grid w-full bg-slate-100 rounded-xl ${padSize} border border-slate-200/50 ${className}`}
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
            className={`flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue ${btnPad} ${
              isSelected
                ? "bg-white text-slate-900 font-semibold shadow-subtle"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={`text-[11px] px-1.5 py-0.2 rounded-full font-semibold ${
                  isSelected
                    ? "bg-blue-100 text-foundit-blue"
                    : "bg-slate-200 text-slate-600"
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
