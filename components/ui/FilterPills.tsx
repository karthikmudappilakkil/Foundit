"use client";

import React from "react";

export interface FilterPillOption {
  id: string;
  label: string;
  count?: number;
}

export interface FilterPillsProps {
  options: FilterPillOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export const FilterPills: React.FC<FilterPillsProps> = ({
  options,
  selectedId,
  onSelect,
  className = "",
}) => {
  return (
    <div
      role="tablist"
      aria-label="Filter by category"
      className={`flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-1 -mx-1 scroll-smooth ${className}`}
    >
      {options.map((option) => {
        const isSelected = option.id === selectedId;
        return (
          <button
            key={option.id}
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(option.id)}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 flex-shrink-0 active:scale-95 ${
              isSelected
                ? "bg-[#1A1A1A] text-white shadow-subtle"
                : "bg-white text-zinc-700 border border-zinc-200/90 hover:border-zinc-300 hover:text-zinc-900"
            }`}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-zinc-100 text-zinc-700"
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
};
