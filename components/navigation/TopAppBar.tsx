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
      className={`sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/95 backdrop-blur-sm border-b border-slate-100 min-h-[56px] transition-all ${className}`}
    >
      <div className="flex items-center gap-3">
        {isSubpage ? (
          <button
            type="button"
            onClick={handleBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none transition-colors -ml-1"
            aria-label="Go back to previous page"
          >
            <ChevronLeft className="w-5 h-5 text-slate-800" strokeWidth={2.2} />
          </button>
        ) : null}

        {variant === "brand" && !title ? (
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-lg text-slate-900 tracking-tight focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg p-0.5"
            aria-label="Foundit Home"
          >
            <div className="w-7 h-7 rounded-full bg-foundit-blue flex items-center justify-center text-white shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-bold text-slate-900 text-lg">Foundit</span>
          </Link>
        ) : (
          <h1
            className={`font-bold text-slate-900 tracking-tight ${
              isSubpage ? "text-base font-semibold" : "text-xl"
            }`}
          >
            {title}
          </h1>
        )}
      </div>

      <div className="flex items-center gap-1">
        {actions ? (
          actions
        ) : (
          <>
            {variant === "brand" && (
              <Link
                href="/browse"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none transition-colors"
                aria-label="Search items"
              >
                <Search className="w-4 h-4 text-slate-700" />
              </Link>
            )}
            <Link
              href="/activity?tab=notifications"
              id="top-nav-notifications-btn"
              className="relative w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none transition-colors"
              aria-label={`Notifications${count > 0 ? ` (${count} unread)` : ""}`}
            >
              <Bell className="w-4 h-4 text-slate-700" />
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-foundit-blue text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </Link>
          </>
        )}
      </div>
    </header>
  );
};
