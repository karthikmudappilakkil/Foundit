"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Search, Clock, User } from "lucide-react";

interface BottomNavProps {
  className?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({ className = "" }) => {
  const pathname = usePathname();

  const navItems = [
    { label: "Dashboard", href: "/", icon: LayoutGrid, exact: true },
    { label: "Search", href: "/browse", icon: Search, exact: false },
    { label: "Activity", href: "/activity", icon: Clock, exact: false },
    { label: "Profile", href: "/profile", icon: User, exact: false },
  ];

  const isItemActive = (href: string, exact: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200/90 shadow-[0_-2px_12px_rgba(0,0,0,0.03)] pb-[env(safe-area-inset-bottom)] transition-all ${className}`}
    >
      <div className="flex items-center justify-around px-2 py-1.5 max-w-md mx-auto min-h-[60px]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col items-center justify-center flex-1 py-1 gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-xl transition-all active:scale-95"
              aria-current={active ? "page" : undefined}
            >
              {/* WhatsApp-inspired pill indicator behind active tab icon */}
              <div
                className={`flex items-center justify-center px-4 py-1 rounded-full transition-all duration-200 ${
                  active
                    ? "bg-[#1A1A1A] text-white shadow-subtle"
                    : "bg-transparent text-zinc-500 group-hover:text-zinc-800 group-hover:bg-zinc-100/60"
                }`}
              >
                <Icon
                  className="w-5 h-5 transition-transform duration-150"
                  strokeWidth={active ? 2.3 : 1.8}
                />
              </div>

              {/* Tab Label with improved mobile typography */}
              <span
                className={`text-[11px] sm:text-xs tracking-tight transition-colors ${
                  active
                    ? "font-bold text-zinc-900"
                    : "font-medium text-zinc-500 group-hover:text-zinc-800"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
