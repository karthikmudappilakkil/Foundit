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
            className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900 flex-shrink-0 ${
              isSelected
                ? "bg-[#1A1A1A] text-white"
                : "bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-zinc-100 text-zinc-600"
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
