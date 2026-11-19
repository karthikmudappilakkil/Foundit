import React from "react";

export type BadgeStatus =
  | "found"
  | "lost"
  | "active"
  | "pending"
  | "approved"
  | "resolved"
  | "rejected";

interface StatusBadgeProps {
  status: BadgeStatus | string;
  className?: string;
  size?: "sm" | "md";
}

const statusStyles: Record<string, { bg: string; text: string; label: string }> = {
  found: {
    bg: "bg-zinc-100 border-zinc-200/90",
    text: "text-zinc-900",
    label: "Found",
  },
  resolved: {
    bg: "bg-zinc-100 border-zinc-200/90",
    text: "text-zinc-700",
    label: "Resolved",
  },
  lost: {
    bg: "bg-zinc-100 border-zinc-200/90",
    text: "text-zinc-900",
    label: "Lost",
  },
  active: {
    bg: "bg-zinc-100 border-zinc-200/90",
    text: "text-zinc-900",
    label: "Active",
  },
  pending: {
    bg: "bg-amber-50/90 border-amber-200",
    text: "text-amber-900",
    label: "Pending",
  },
  approved: {
    bg: "bg-zinc-900 border-zinc-900",
    text: "text-white",
    label: "Approved",
  },
  rejected: {
    bg: "bg-zinc-100 border-zinc-200/90",
    text: "text-zinc-600",
    label: "Rejected",
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  className = "",
  size = "md",
}) => {
  const key = status.toLowerCase();
  const config = statusStyles[key] || {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-800",
    label: status,
  };

  const sizeClass =
    size === "sm"
      ? "text-xs px-2.5 py-0.5 font-bold"
      : "text-xs sm:text-sm px-3 py-1 font-bold";

  return (
    <span
      className={`inline-flex items-center rounded-full border tracking-tight capitalize ${config.bg} ${config.text} ${sizeClass} ${className}`}
    >
      {config.label}
    </span>
  );
};
