"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Bell, Search, Sparkles } from "lucide-react";

export interface TopAppBarProps {
  title?: string;
  variant?: "brand" | "title" | "subpage";
  showBack?: boolean;
  backHref?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  unreadNotificationsCount?: number;
  className?: string;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({
  title,
  variant = "brand",
  showBack,
  backHref,
  onBack,
  actions,
  unreadNotificationsCount: explicitCount,
  className = "",
}) => {
  const router = useRouter();
  const [liveUnreadCount, setLiveUnreadCount] = React.useState<number>(0);

  React.useEffect(() => {
    if (explicitCount !== undefined) {
      setLiveUnreadCount(explicitCount);
      return;
    }

    let isMounted = true;
    fetch("/api/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data?.unreadCount !== undefined) {
          setLiveUnreadCount(data.unreadCount);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [explicitCount]);

  const count = explicitCount !== undefined ? explicitCount : liveUnreadCount;

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (backHref) {
      router.push(backHref);
    } else {
      router.back();
    }
  };

  const isSubpage = variant === "subpage" || showBack;

  return (
    <header
      className={`sticky top-0 z-30 flex items-center justify-between px-5 py-3.5 bg-white/95 backdrop-blur-sm border-b border-zinc-200/80 min-h-[56px] transition-all ${className}`}
    >
      <div className="flex items-center gap-2.5">
        {isSubpage ? (
          <button
            type="button"
            onClick={handleBack}
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 focus-visible:ring-1 focus-visible:ring-zinc-900 focus-visible:outline-none transition-colors -ml-1"
            aria-label="Go back to previous page"
          >
            <ChevronLeft className="w-5 h-5 text-zinc-900" strokeWidth={2} />
          </button>
        ) : null}

        {variant === "brand" && !title ? (
          <Link
            href="/"
            className="font-bold text-xl text-[#1A1A1A] tracking-tight focus-visible:ring-1 focus-visible:ring-zinc-900 rounded px-0.5"
            aria-label="Foundit Home"
          >
            foundit
          </Link>
        ) : (
          <h1
            className={`font-semibold text-zinc-900 tracking-tight ${
              isSubpage ? "text-sm font-semibold" : "text-lg font-bold"
            }`}
          >
            {title}
          </h1>
        )}
      </div>

      <div className="flex items-center gap-2">
        {actions ? (
          actions
        ) : (
          <>
            <Link
              href="/activity?tab=notifications"
              id="top-nav-notifications-btn"
              className="relative w-8 h-8 rounded-full flex items-center justify-center text-zinc-600 hover:bg-zinc-100 focus-visible:ring-1 focus-visible:ring-zinc-900 focus-visible:outline-none transition-colors"
              aria-label={`Notifications${count > 0 ? ` (${count} unread)` : ""}`}
            >
              <Bell className="w-4 h-4 text-zinc-800" strokeWidth={1.8} />
              {count > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#1A1A1A] text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </Link>
            <Link
              href="/profile"
              className="w-8 h-8 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:ring-1 focus-visible:ring-zinc-900 transition-colors"
              aria-label="Student Profile"
            >
              <span className="text-xs font-medium">U</span>
            </Link>
          </>
        )}
      </div>
    </header>
  );
};
