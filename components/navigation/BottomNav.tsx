"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Search,
  Clock,
  User,
} from "lucide-react";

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
    <div
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 flex justify-center pointer-events-none pb-[env(safe-area-inset-bottom)] ${className}`}
    >
      <div className="w-full pointer-events-auto bg-white/95 backdrop-blur-md border-t border-zinc-200/80 shadow-subtle">
        <nav
          className="flex items-center justify-around px-3 py-2 max-w-md mx-auto min-h-[58px]"
          aria-label="Main Navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center flex-1 py-1 gap-1 focus-visible:ring-1 focus-visible:ring-zinc-900 rounded-lg transition-colors ${
                  active
                    ? "text-[#1A1A1A] font-semibold"
                    : "text-zinc-400 hover:text-zinc-600 font-normal"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon
                  className="w-4 h-4"
                  strokeWidth={active ? 2.2 : 1.7}
                />
                <span className="text-[10px] tracking-tight">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
