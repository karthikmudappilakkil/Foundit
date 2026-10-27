import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import { StatusBadge, BadgeStatus } from "@/components/ui/StatusBadge";

export interface ItemCardProps {
  id: string;
  name: string;
  category: string;
  subtitle?: string;
  dateOrTime: string;
  status?: BadgeStatus | string;
  href?: string;
  showChevron?: boolean;
  actionLabel?: string;
  onClick?: () => void;
  className?: string;
}

export const ItemCard: React.FC<ItemCardProps> = ({
  id,
  name,
  category,
  subtitle,
  dateOrTime,
  status,
  href,
  showChevron = false,
  actionLabel = "Claim",
  onClick,
  className = "",
}) => {
  const targetHref = href || `/items/${id}`;

  const content = (
    <div
      className={`group flex items-center justify-between p-3.5 bg-white rounded-xl border border-zinc-200/80 hover:border-zinc-300 transition-all ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <CategoryIcon category={category} size="md" />

        <div className="flex flex-col min-w-0">
          <span className="font-semibold text-zinc-900 text-sm tracking-tight truncate group-hover:text-black transition-colors">
            {name}
          </span>
          {subtitle && (
            <span className="text-xs text-zinc-500 truncate mt-0.5">
              {subtitle}
            </span>
          )}
          <span className="text-[11px] text-zinc-400 mt-0.5">
            {dateOrTime}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-3">
        {status ? (
          <StatusBadge status={status} size="sm" />
        ) : (
          <span className="inline-flex items-center justify-center px-3 py-1 text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-lg group-hover:border-zinc-300 transition-colors">
            {actionLabel}
          </span>
        )}
        {showChevron && (
          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 transition-colors" />
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900 rounded-xl"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={targetHref}
      className="block w-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900 rounded-xl"
    >
      {content}
    </Link>
  );
};
