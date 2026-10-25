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
    bg: "bg-emerald-50 border-emerald-200/60",
    text: "text-emerald-700",
    label: "Found",
  },
  resolved: {
    bg: "bg-emerald-50 border-emerald-200/60",
    text: "text-emerald-700",
    label: "Resolved",
  },
  lost: {
    bg: "bg-rose-50 border-rose-200/60",
    text: "text-rose-700",
    label: "Lost",
  },
  active: {
    bg: "bg-blue-50 border-blue-200/60",
    text: "text-blue-700",
    label: "Active",
  },
  pending: {
    bg: "bg-amber-50 border-amber-200/60",
    text: "text-amber-700",
    label: "Pending",
  },
  approved: {
    bg: "bg-emerald-50 border-emerald-200/60",
    text: "text-emerald-700",
    label: "Approved",
  },
  rejected: {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-600",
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
    text: "text-slate-700",
    label: status,
  };

  const sizeClass =
    size === "sm"
      ? "text-[11px] px-2 py-0.5"
      : "text-xs px-2.5 py-1 font-medium";

  return (
    <span
      className={`inline-flex items-center rounded-full border tracking-wide capitalize ${config.bg} ${config.text} ${sizeClass} ${className}`}
    >
      {config.label}
    </span>
  );
};
