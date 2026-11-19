"use client";

import React from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ChevronLeft, Bell } from "lucide-react";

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
  const pathname = usePathname();
  const [liveUnreadCount, setLiveUnreadCount] = React.useState<number>(0);
  const [isVisible, setIsVisible] = React.useState<boolean>(true);
  const lastScrollY = React.useRef<number>(0);
  const isVisibleRef = React.useRef<boolean>(true);
  const ticking = React.useRef<boolean>(false);

  // Intelligent Scroll-Aware Hide on Scroll Down / Reveal on Scroll Up
  React.useEffect(() => {
    const SCROLL_THRESHOLD = 12; // Minimum px delta to trigger change
    const TOP_THRESHOLD = 20; // Always visible near top

    const handleScroll = () => {
      if (!ticking.current) {
        window.requestAnimationFrame(() => {
          const currentScrollY = Math.max(0, window.scrollY);
          const diff = currentScrollY - lastScrollY.current;

          if (currentScrollY <= TOP_THRESHOLD) {
            // Immediately reveal at top of page
            if (!isVisibleRef.current) {
              isVisibleRef.current = true;
              setIsVisible(true);
            }
          } else if (diff > SCROLL_THRESHOLD && currentScrollY > 60) {
            // Scrolling down -> smoothly hide
            if (isVisibleRef.current) {
              isVisibleRef.current = false;
              setIsVisible(false);
            }
          } else if (diff < -SCROLL_THRESHOLD) {
            // Scrolling up -> smoothly reveal
            if (!isVisibleRef.current) {
              isVisibleRef.current = true;
              setIsVisible(true);
            }
          }

          lastScrollY.current = currentScrollY;
          ticking.current = false;
        });
        ticking.current = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Notifications live polling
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

  const navLinks = [
    { label: "Dashboard", href: "/", exact: true },
    { label: "Search", href: "/browse", exact: false },
    { label: "Activity", href: "/activity", exact: false },
    { label: "Profile", href: "/profile", exact: false },
  ];

  const isLinkActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <header
      className={`sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-zinc-200/80 min-h-[56px] sm:min-h-[60px] transition-transform duration-300 ease-in-out motion-reduce:transition-none will-change-transform ${
        isVisible ? "translate-y-0" : "-translate-y-full"
      } ${className}`}
    >
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 sm:gap-4">
          {isSubpage ? (
            <button
              type="button"
              onClick={handleBack}
              className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 active:scale-95 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none transition-all -ml-1"
              aria-label="Go back to previous page"
            >
              <ChevronLeft className="w-5 h-5 text-zinc-900" strokeWidth={2.2} />
            </button>
          ) : null}

          {variant === "brand" && !title ? (
            <Link
              href="/"
              className="flex items-center gap-2.5 font-extrabold text-xl sm:text-2xl text-[#1A1A1A] tracking-tight focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-lg px-1 py-0.5 active:scale-98 transition-all"
              aria-label="Foundit Home"
            >
              <span className="w-3.5 h-3.5 rounded-full bg-[#1A1A1A] inline-block shadow-sm" />
              <span>foundit</span>
            </Link>
          ) : (
            <h1
              className={`font-bold text-zinc-900 tracking-tight ${
                isSubpage ? "text-base sm:text-lg" : "text-lg sm:text-xl"
              }`}
            >
              {title}
            </h1>
          )}

          {/* Desktop Primary Navigation Bar */}
          <nav className="hidden md:flex items-center gap-1.5 ml-6" aria-label="Desktop Navigation">
            {navLinks.map((link) => {
              const active = isLinkActive(link.href, link.exact);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm tracking-tight transition-all ${
                    active
                      ? "bg-zinc-100 text-zinc-900 font-bold shadow-subtle"
                      : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 font-medium"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {actions ? (
            actions
          ) : (
            <>
              <Link
                href="/activity?tab=notifications"
                id="top-nav-notifications-btn"
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-zinc-700 hover:bg-zinc-100 active:scale-95 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none transition-all"
                aria-label={`Notifications${count > 0 ? ` (${count} unread)` : ""}`}
              >
                <Bell className="w-4.5 h-4.5 text-zinc-800" strokeWidth={2} />
                {count > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#1A1A1A] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {count > 9 ? "9+" : count}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                className="w-9 h-9 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center hover:bg-zinc-800 active:scale-95 focus-visible:ring-2 focus-visible:ring-zinc-900 transition-all shadow-subtle"
                aria-label="Student Profile"
              >
                <span className="text-xs sm:text-sm font-bold">U</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
