"use client";

import React, { useEffect } from "react";
import { RefreshCw, X } from "lucide-react";
import { usePwa } from "./PwaContext";
import { Button } from "@/components/ui/Button";

export function PwaUpdateToast() {
  const {
    isUpdateAvailable,
    isUpdateToastDismissed,
    dismissUpdateToast,
    applyUpdate,
  } = usePwa();

  // Keyboard accessibility: Escape key dismisses the update toast
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isUpdateAvailable && !isUpdateToastDismissed) {
        dismissUpdateToast();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isUpdateAvailable, isUpdateToastDismissed, dismissUpdateToast]);

  if (!isUpdateAvailable || isUpdateToastDismissed) {
    return null;
  }

  return (
    <aside
      role="alert"
      aria-live="polite"
      aria-label="Application update available"
      className="fixed z-50 top-4 left-4 right-4 sm:left-auto sm:right-6 sm:top-6 sm:max-w-sm w-auto bg-white/95 backdrop-blur-md border border-zinc-200/90 rounded-2xl shadow-float p-4 animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Update Icon */}
        <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] text-white flex items-center justify-center flex-shrink-0 shadow-subtle mt-0.5">
          <RefreshCw className="w-5 h-5 text-white" />
        </div>

        {/* Content */}
        <div className="flex flex-col flex-1 min-w-0 pr-1">
          <h2 className="text-sm font-bold text-zinc-900 tracking-tight leading-tight">
            Update Available
          </h2>
          <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed">
            A new version of Foundit is ready. Update now to load the latest features and security improvements.
          </p>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={dismissUpdateToast}
          aria-label="Dismiss update notification"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors -mr-1 -mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Action Buttons */}
      <div className="mt-3.5 pt-3 border-t border-zinc-100 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={dismissUpdateToast}
          className="px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
        >
          Later
        </button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={applyUpdate}
          leftIcon={<RefreshCw className="w-3.5 h-3.5 flex-shrink-0" />}
          className="text-xs font-bold px-3.5 py-1.5"
          aria-label="Apply application update and reload"
        >
          Update Now
        </Button>
      </div>
    </aside>
  );
}
