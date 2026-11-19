"use client";

import React, { useEffect } from "react";
import { X, Download } from "lucide-react";
import { usePwa } from "./PwaContext";

export function PwaInstallPrompt() {
  const {
    isPopupVisible,
    isInstalled,
    isIOSSafari,
    triggerInstall,
    dismissPopup,
  } = usePwa();

  // Keyboard accessibility: Escape key dismisses the automatic popup
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isPopupVisible) {
        dismissPopup();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPopupVisible, dismissPopup]);

  if (!isPopupVisible || isInstalled) {
    return null;
  }

  return (
    <aside
      role="dialog"
      aria-label="Install Foundit Application"
      aria-modal="false"
      className="fixed z-50 bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-sm w-auto bg-white/95 backdrop-blur-md border border-zinc-200/90 rounded-2xl shadow-float p-4 transition-all duration-200 animate-in fade-in slide-in-from-bottom-3"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Foundit Brand Icon */}
        <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] flex items-center justify-center flex-shrink-0 shadow-subtle">
          <div className="w-6 h-6 rounded-full border-2 border-white flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-white" />
          </div>
        </div>

        {/* Content */}
        <div className="flex flex-col flex-1 min-w-0 pr-1">
          <h2 className="text-sm font-bold text-zinc-900 tracking-tight leading-tight">
            Install Foundit
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
            Get quicker access to your campus lost &amp; found platform.
          </p>
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={dismissPopup}
          aria-label="Close install prompt"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors -mr-1 -mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Action / Instructions depending on platform */}
      <div className="mt-3.5 pt-3 border-t border-zinc-100">
        {isIOSSafari ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] text-zinc-600 bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/60 leading-normal">
              {/* Apple iOS Safari Share sheet icon */}
              <svg
                className="w-4 h-4 text-zinc-800 flex-shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
              <span>
                Tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={dismissPopup}
              className="w-full py-2 px-3 text-xs font-semibold text-zinc-800 bg-white hover:bg-zinc-50 border border-zinc-200 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerInstall()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-[#1A1A1A] hover:bg-black text-white text-xs font-semibold shadow-subtle transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={dismissPopup}
              className="py-2 px-3 text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
            >
              Not now
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
