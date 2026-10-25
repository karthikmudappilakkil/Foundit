"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Search,
  Plus,
  Clock,
  User,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";

interface BottomNavProps {
  className?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({ className = "" }) => {
  const pathname = usePathname();
  const [showReportMenu, setShowReportMenu] = useState(false);

  const navItems = [
    { label: "Home", href: "/", icon: Home, exact: true },
    { label: "Browse", href: "/browse", icon: Search, exact: false },
    // Center FAB is handled separately
    { label: "My Activity", href: "/activity", icon: Clock, exact: false },
    { label: "Profile", href: "/profile", icon: User, exact: false },
  ];

  const isItemActive = (href: string, exact: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <>
      {/* Quick Action Modal when Center (+) is tapped */}
      {showReportMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowReportMenu(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Report Item Options"
        >
          <div
            className="w-full max-w-mobile bg-white rounded-t-3xl p-5 shadow-2xl border-t border-slate-100 flex flex-col gap-3 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="font-semibold text-slate-900 text-base">
                What would you like to report?
              </span>
              <button
                type="button"
                onClick={() => setShowReportMenu(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none"
                aria-label="Close report menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <Link
              href="/report/lost"
              onClick={() => setShowReportMenu(false)}
              className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-rose-50/70 border border-rose-100 text-slate-800 hover:bg-rose-100/60 transition-colors focus-visible:ring-2 focus-visible:ring-foundit-blue"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold text-slate-900 text-sm">
                  Report Lost Item
                </span>
                <span className="text-xs text-slate-500">
                  Notify campus safety and track missing belongings
                </span>
              </div>
            </Link>

            <Link
              href="/report/found"
              onClick={() => setShowReportMenu(false)}
              className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-slate-800 hover:bg-blue-100/60 transition-colors focus-visible:ring-2 focus-visible:ring-foundit-blue"
            >
              <div className="w-10 h-10 rounded-xl bg-foundit-blue text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold text-slate-900 text-sm">
                  Report Found Item
                </span>
                <span className="text-xs text-slate-500">
                  Help return an item found on campus to its owner
                </span>
              </div>
            </Link>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Dock */}
      <nav
        className={`fixed bottom-0 left-0 right-0 max-w-mobile mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200/70 px-3 py-2 z-40 flex items-center justify-around shadow-subtle ${className}`}
        aria-label="Main Mobile Navigation"
      >
        {/* Tab 1: Home */}
        {(() => {
          const item = navItems[0];
          const active = isItemActive(item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center min-w-[56px] py-1 gap-1 focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg transition-colors ${
                active ? "text-foundit-blue font-semibold" : "text-slate-400 hover:text-slate-600"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.8} />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </Link>
          );
        })()}

        {/* Tab 2: Browse */}
        {(() => {
          const item = navItems[1];
          const active = isItemActive(item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center min-w-[56px] py-1 gap-1 focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg transition-colors ${
                active ? "text-foundit-blue font-semibold" : "text-slate-400 hover:text-slate-600"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.8} />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </Link>
          );
        })()}

        {/* Center Action Button (+) */}
        <div className="flex flex-col items-center justify-center -mt-6">
          <button
            type="button"
            onClick={() => setShowReportMenu(true)}
            className="w-12 h-12 rounded-full bg-foundit-blue text-white flex items-center justify-center shadow-float hover:bg-foundit-blue-700 active:scale-95 transition-all focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:ring-offset-2"
            aria-label="Report lost or found item"
            aria-expanded={showReportMenu}
          >
            <Plus className="w-6 h-6 stroke-[2.4]" />
          </button>
        </div>

        {/* Tab 3: My Activity */}
        {(() => {
          const item = navItems[2];
          const active = isItemActive(item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center min-w-[56px] py-1 gap-1 focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg transition-colors ${
                active ? "text-foundit-blue font-semibold" : "text-slate-400 hover:text-slate-600"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.8} />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </Link>
          );
        })()}

        {/* Tab 4: Profile */}
        {(() => {
          const item = navItems[3];
          const active = isItemActive(item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center min-w-[56px] py-1 gap-1 focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg transition-colors ${
                active ? "text-foundit-blue font-semibold" : "text-slate-400 hover:text-slate-600"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.8} />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </Link>
          );
        })()}
      </nav>
    </>
  );
};
