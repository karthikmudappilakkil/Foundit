"use client";

import React, { useState, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { X, Download } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISSAL_KEY = "foundit_pwa_dismissed_until";
const DISMISSAL_DAYS = 14;

export function PwaInstallPrompt() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  // Register service worker and detect standalone state
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Check if already installed or running in standalone PWA mode
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes("android-app://");

    if (isStandalone) {
      setIsInstalled(true);
      return;
    }

    // 2. Register Service Worker
    if ("serviceWorker" in navigator) {
      const registerSW = () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            // Check for updates periodically
            reg.onupdatefound = () => {
              const installingWorker = reg.installing;
              if (installingWorker) {
                installingWorker.onstatechange = () => {
                  if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
                    console.debug("[Foundit PWA] New version available.");
                  }
                };
              }
            };
          })
          .catch((err) => {
            console.debug("[Foundit PWA] Service worker registration notice:", err);
          });
      };

      if (document.readyState === "complete") {
        registerSW();
      } else {
        window.addEventListener("load", registerSW, { once: true });
      }
    }

    // 3. Detect iOS Safari
    const ua = window.navigator.userAgent;
    const isIosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    const isSafari =
      isIosDevice &&
      !/CriOS|FxiOS|OPiOS|mercury|EdgiOS/i.test(ua) &&
      /WebKit/i.test(ua);

    if (isIosDevice && isSafari && !isStandalone) {
      setIsIOS(true);
    }

    // 4. Capture native beforeinstallprompt for Chromium / Android / Desktop Chrome
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // 5. Listen for successful app installation
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsVisible(false);
      setDeferredPrompt(null);
      localStorage.setItem("foundit_pwa_installed", "true");
    };

    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Determine whether to display the prompt with a reasonable delay
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isInstalled) return;

    // Do not show on /login page unless user enters application
    if (pathname === "/login") {
      setIsVisible(false);
      return;
    }

    // Check dismissal cooldown in localStorage
    const dismissedUntil = localStorage.getItem(DISMISSAL_KEY);
    if (dismissedUntil && Date.now() < Number(dismissedUntil)) {
      setIsVisible(false);
      return;
    }

    // Only show if eligible (deferredPrompt ready OR iOS Safari eligible)
    if (deferredPrompt || isIOS) {
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 3500); // 3.5s delay to avoid disrupting immediate first page interactions

      return () => clearTimeout(timer);
    }
  }, [deferredPrompt, isIOS, isInstalled, pathname]);

  const handleDismiss = useCallback(() => {
    setIsVisible(false);
    if (typeof window !== "undefined") {
      const cooldownTime = Date.now() + DISMISSAL_DAYS * 24 * 60 * 60 * 1000;
      localStorage.setItem(DISMISSAL_KEY, cooldownTime.toString());
    }
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;

      if (choiceResult.outcome === "accepted") {
        setIsVisible(false);
        setIsInstalled(true);
      } else {
        // User dismissed native prompt; honor dismissal period
        handleDismiss();
      }
    } catch (err) {
      console.debug("[Foundit PWA] Install prompt error:", err);
      handleDismiss();
    } finally {
      setDeferredPrompt(null);
    }
  };

  // Keyboard accessibility: Escape key dismisses
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isVisible) {
        handleDismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVisible, handleDismiss]);

  if (!isVisible || isInstalled) {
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
          onClick={handleDismiss}
          aria-label="Close install prompt"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors -mr-1 -mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Action / Instructions depending on platform */}
      <div className="mt-3.5 pt-3 border-t border-zinc-100">
        {isIOS ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[11px] text-zinc-600 bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/60 leading-normal">
              {/* Apple iOS Safari Share sheet icon (square with upward arrow) */}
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
              onClick={handleDismiss}
              className="w-full py-2 px-3 text-xs font-semibold text-zinc-800 bg-white hover:bg-zinc-50 border border-zinc-200 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-[#1A1A1A] hover:bg-black text-white text-xs font-semibold shadow-subtle transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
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
