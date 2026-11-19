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
      className={`group flex items-center justify-between p-3.5 sm:p-4 bg-white rounded-2xl border border-zinc-200/90 hover:border-zinc-300 shadow-subtle active:scale-[0.99] transition-all duration-150 ${className}`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <CategoryIcon category={category} size="md" />

        <div className="flex flex-col min-w-0">
          <span className="font-bold text-zinc-900 text-sm sm:text-base tracking-tight truncate group-hover:text-black transition-colors">
            {name}
          </span>
          {subtitle && (
            <span className="text-xs sm:text-sm text-zinc-600 truncate mt-0.5 font-medium">
              {subtitle}
            </span>
          )}
          <span className="text-xs text-zinc-400 mt-0.5 font-medium">
            {dateOrTime}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0 ml-3">
        {status ? (
          <StatusBadge status={status} size="sm" />
        ) : (
          <span className="inline-flex items-center justify-center px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-zinc-800 bg-white border border-zinc-200 rounded-xl group-hover:border-zinc-300 transition-colors shadow-subtle">
            {actionLabel}
          </span>
        )}
        {showChevron && (
          <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-zinc-800 transition-colors" />
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-2xl"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={targetHref}
      className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-2xl"
    >
      {content}
    </Link>
  );
};
