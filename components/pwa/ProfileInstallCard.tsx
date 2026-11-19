"use client";

import React, { useState, useEffect } from "react";
import { Download, CheckCircle2, X, RefreshCw } from "lucide-react";
import { usePwa } from "./PwaContext";
import { Button } from "@/components/ui/Button";

export function ProfileInstallCard() {
  const {
    isInstalled,
    isStandalone,
    triggerInstall,
    instructionModal,
    platform,
    isIOSSafari,
    isIOSOther,
    isUpdateAvailable,
    applyUpdate,
  } = usePwa();
  const [isInstalling, setIsInstalling] = useState(false);

  const handleInstallClick = async () => {
    setIsInstalling(true);
    try {
      await triggerInstall();
    } finally {
      setIsInstalling(false);
    }
  };

  // Keyboard accessibility: Escape key dismisses the instruction modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && instructionModal.isOpen) {
        instructionModal.close();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [instructionModal]);

  return (
    <>
      {/* ─── Profile Installation Card matching Institutional Minimalism ─── */}
      <section
        aria-label="Application Installation"
        className="p-4 rounded-2xl bg-white border border-zinc-200 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* Brand/Install Icon */}
          <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] text-white flex items-center justify-center flex-shrink-0 shadow-subtle mt-0.5">
            <Download className="w-5 h-5 text-white" />
          </div>

          <div className="flex flex-col min-w-0 pr-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-zinc-900 tracking-tight">
                Install Foundit
              </h2>
              {isInstalled && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-200">
                  Installed
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed mt-0.5">
              Install Foundit on your device for quick access from your home screen.
            </p>
          </div>
        </div>

        {/* Action Button / Installed Badge / Update Available */}
        <div className="w-full sm:w-auto flex items-center justify-end flex-shrink-0 pt-1 sm:pt-0">
          {isUpdateAvailable ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5 flex-shrink-0" />}
              onClick={applyUpdate}
              className="w-full sm:w-auto whitespace-nowrap bg-zinc-900 hover:bg-black text-white"
              aria-label="Update Foundit Application"
            >
              Update Available
            </Button>
          ) : isInstalled ? (
            <div
              role="status"
              aria-label="Foundit is already installed on this device"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-semibold border border-zinc-200 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-zinc-900" />
              <span>Already Installed</span>
            </div>
          ) : (
            <Button
              type="button"
              id="profile-install-app-btn"
              variant="primary"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5 flex-shrink-0" />}
              onClick={handleInstallClick}
              disabled={isInstalling}
              className="w-full sm:w-auto whitespace-nowrap"
              aria-label="Install Foundit Application"
            >
              Install App
            </Button>
          )}
        </div>
      </section>

      {/* ─── Accessible Instruction Modal for iOS & Unsupported Native Browsers ─── */}
      {instructionModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-instructions-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              instructionModal.close();
            }
          }}
        >
          <div className="relative w-full max-w-sm bg-white rounded-2xl border border-zinc-200 shadow-float p-5 flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1A1A1A] text-white flex items-center justify-center flex-shrink-0 shadow-subtle">
                  <Download className="w-4 h-4 text-white" />
                </div>
                <div className="flex flex-col">
                  <h3
                    id="install-instructions-title"
                    className="text-sm font-bold text-zinc-900 tracking-tight"
                  >
                    Install Foundit
                  </h3>
                  <span className="text-[11px] text-zinc-400 font-medium">
                    {instructionModal.type === "ios-safari"
                      ? "iOS Safari Installation"
                      : instructionModal.type === "ios-other"
                      ? "iOS Browser Guidance"
                      : "Browser Installation"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={instructionModal.close}
                aria-label="Close installation instructions"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors -mr-1 -mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Instruction Body by Platform */}
            {instructionModal.type === "ios-safari" ? (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  To install Foundit on your iPhone or iPad, follow these quick steps in Safari:
                </p>

                <div className="flex flex-col gap-2 rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 text-xs text-zinc-800">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-zinc-900 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      1
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span>Tap the</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-zinc-200 font-semibold text-zinc-900">
                        {/* Apple iOS Safari Share sheet icon */}
                        <svg
                          className="w-3.5 h-3.5 text-zinc-900 flex-shrink-0"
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
                        Share
                      </span>
                      <span>button in Safari&apos;s toolbar.</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-1">
                    <span className="w-5 h-5 rounded-full bg-zinc-900 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Scroll down and select <strong>Add to Home Screen</strong>.
                    </span>
                  </div>

                  <div className="flex items-start gap-2.5 pt-1">
                    <span className="w-5 h-5 rounded-full bg-zinc-900 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Tap <strong>Add</strong> in the top-right corner to confirm.
                    </span>
                  </div>
                </div>
              </div>
            ) : instructionModal.type === "ios-other" ? (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Apple iOS restricts Home Screen installation to the <strong>Safari</strong> browser.
                </p>

                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs text-zinc-700 flex flex-col gap-2">
                  <span className="font-semibold text-zinc-900">
                    How to install:
                  </span>
                  <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-relaxed">
                    <li>Copy this page URL or open Safari.</li>
                    <li>Navigate to Foundit in Safari.</li>
                    <li>Tap the Share button and select <strong>Add to Home Screen</strong>.</li>
                  </ol>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Your browser does not trigger an automatic install prompt. You can install Foundit directly from your browser menu:
                </p>

                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs text-zinc-700 flex flex-col gap-2">
                  <span className="font-semibold text-zinc-900">
                    Menu instructions:
                  </span>
                  <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-relaxed">
                    <li>Open your browser menu (the three dots <strong>⋮</strong> or settings icon in your toolbar).</li>
                    <li>Look for <strong>Install Foundit</strong> or <strong>Add to Home screen</strong>.</li>
                    <li>Confirm the prompt to install the application.</li>
                  </ol>
                </div>
              </div>
            )}

            {/* Footer Action */}
            <div className="pt-1">
              <Button
                type="button"
                variant="primary"
                size="sm"
                fullWidth
                onClick={instructionModal.close}
              >
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
