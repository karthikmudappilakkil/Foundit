"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type PwaPlatform =
  | "android"
  | "ios-safari"
  | "ios-other"
  | "desktop"
  | "other";

export interface PwaContextValue {
  isInstalled: boolean;
  isInstallable: boolean;
  platform: PwaPlatform;
  isIOS: boolean;
  isIOSSafari: boolean;
  isIOSOther: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  triggerInstall: () => Promise<{
    outcome: "accepted" | "dismissed" | "modal_opened" | "already_installed";
  }>;
  // Automatic popup controls
  isPopupVisible: boolean;
  dismissPopup: () => void;
  // Instruction modal state for manual installation workflows
  instructionModal: {
    isOpen: boolean;
    type: "ios-safari" | "ios-other" | "browser-menu" | null;
    open: (type: "ios-safari" | "ios-other" | "browser-menu") => void;
    close: () => void;
  };
}

const DISMISSAL_KEY = "foundit_pwa_dismissed_until";
const DISMISSAL_DAYS = 14;

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isPopupVisible, setIsPopupVisible] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatform>("other");
  const [isIOS, setIsIOS] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);
  const [isIOSOther, setIsIOSOther] = useState(false);
  const [modalType, setModalType] = useState<
    "ios-safari" | "ios-other" | "browser-menu" | null
  >(null);

  // Initialize environment, detect standalone state, platform, and service worker
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Detect if running in standalone PWA window
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
          true ||
        document.referrer.includes("android-app://") ||
        localStorage.getItem("foundit_pwa_installed") === "true";

      if (isStandaloneMode) {
        setIsInstalled(true);
      }
      return isStandaloneMode;
    };

    const standalone = checkStandalone();

    // 2. Platform Detection
    const ua = window.navigator.userAgent;
    const isIosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" &&
        window.navigator.maxTouchPoints > 1);
    const isSafariOnIos =
      isIosDevice &&
      !/CriOS|FxiOS|OPiOS|mercury|EdgiOS/i.test(ua) &&
      /WebKit/i.test(ua);
    const isOtherBrowserOnIos = isIosDevice && !isSafariOnIos;
    const isAndroidDevice = /Android/i.test(ua);
    const isDesktopDevice =
      !isIosDevice && !isAndroidDevice && window.innerWidth >= 768;

    setIsIOS(isIosDevice);
    setIsIOSSafari(isSafariOnIos);
    setIsIOSOther(isOtherBrowserOnIos);

    if (isSafariOnIos) {
      setPlatform("ios-safari");
    } else if (isOtherBrowserOnIos) {
      setPlatform("ios-other");
    } else if (isAndroidDevice) {
      setPlatform("android");
    } else if (isDesktopDevice) {
      setPlatform("desktop");
    } else {
      setPlatform("other");
    }

    // 3. Register Service Worker with complete-state guard
    if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      if (typeof caches !== "undefined") {
        caches.delete("foundit-static-v1");
      }
    }

    if ("serviceWorker" in navigator) {
      const registerSW = () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            reg.onupdatefound = () => {
              const installingWorker = reg.installing;
              if (installingWorker) {
                installingWorker.onstatechange = () => {
                  if (
                    installingWorker.state === "installed" &&
                    navigator.serviceWorker.controller
                  ) {
                    console.debug("[Foundit PWA] New version available.");
                  }
                };
              }
            };
          })
          .catch((err) => {
            console.debug("[Foundit PWA] Service worker registration:", err);
          });
      };

      if (document.readyState === "complete") {
        registerSW();
      } else {
        window.addEventListener("load", registerSW, { once: true });
      }
    }

    // 4. Capture native beforeinstallprompt (single listener)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt
    );

    // 5. Listen for successful installation (single listener)
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsPopupVisible(false);
      setDeferredPrompt(null);
      setModalType(null);
      try {
        localStorage.setItem("foundit_pwa_installed", "true");
      } catch {
        // Safe storage fallback
      }
    };

    window.addEventListener("appinstalled", handleAppInstalled);

    // Listen to display-mode changes
    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setIsPopupVisible(false);
      }
    };
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleDisplayModeChange);
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener("change", handleDisplayModeChange);
      }
    };
  }, []);

  // Determine automatic popup visibility
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isInstalled) return;

    // Do not show on /login page
    if (pathname === "/login") {
      setIsPopupVisible(false);
      return;
    }

    // Check dismissal cooldown in localStorage
    try {
      const dismissedUntil = localStorage.getItem(DISMISSAL_KEY);
      if (dismissedUntil && Date.now() < Number(dismissedUntil)) {
        setIsPopupVisible(false);
        return;
      }
    } catch {
      // Ignore storage access error
    }

    // Only show if eligible (deferredPrompt ready OR iOS Safari eligible)
    if (deferredPrompt || isIOSSafari) {
      const timer = setTimeout(() => {
        setIsPopupVisible(true);
      }, 3500);

      return () => clearTimeout(timer);
    }
  }, [deferredPrompt, isIOSSafari, isInstalled, pathname]);

  const dismissPopup = useCallback(() => {
    setIsPopupVisible(false);
    if (typeof window !== "undefined") {
      try {
        const cooldownTime = Date.now() + DISMISSAL_DAYS * 24 * 60 * 60 * 1000;
        localStorage.setItem(DISMISSAL_KEY, cooldownTime.toString());
      } catch {
        // Ignore storage error
      }
    }
  }, []);

  const openInstructionModal = useCallback(
    (type: "ios-safari" | "ios-other" | "browser-menu") => {
      setModalType(type);
    },
    []
  );

  const closeInstructionModal = useCallback(() => {
    setModalType(null);
  }, []);

  // Universal installation trigger callable from popup or Profile button
  const triggerInstall = useCallback(async (): Promise<{
    outcome: "accepted" | "dismissed" | "modal_opened" | "already_installed";
  }> => {
    if (isInstalled) {
      return { outcome: "already_installed" };
    }

    // 1. If native beforeinstallprompt is ready (Android, Edge, Chrome Desktop)
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setIsInstalled(true);
          setIsPopupVisible(false);
          try {
            localStorage.setItem("foundit_pwa_installed", "true");
          } catch {}
          setDeferredPrompt(null);
          return { outcome: "accepted" };
        } else {
          // User dismissed the native dialog; void prompt without claiming success
          setDeferredPrompt(null);
          return { outcome: "dismissed" };
        }
      } catch (err) {
        console.debug("[Foundit PWA] Native install prompt error:", err);
        setDeferredPrompt(null);
        openInstructionModal("browser-menu");
        return { outcome: "modal_opened" };
      }
    }

    // 2. If on iOS Safari
    if (isIOSSafari) {
      openInstructionModal("ios-safari");
      return { outcome: "modal_opened" };
    }

    // 3. If on iOS Non-Safari (Chrome/Firefox/Edge on iOS)
    if (isIOSOther) {
      openInstructionModal("ios-other");
      return { outcome: "modal_opened" };
    }

    // 4. If prompt is not available on Android/Desktop (e.g. Firefox, Safari desktop, or already prompted)
    openInstructionModal("browser-menu");
    return { outcome: "modal_opened" };
  }, [deferredPrompt, isInstalled, isIOSSafari, isIOSOther, openInstructionModal]);

  return (
    <PwaContext.Provider
      value={{
        isInstalled,
        isInstallable: !isInstalled,
        platform,
        isIOS,
        isIOSSafari,
        isIOSOther,
        deferredPrompt,
        triggerInstall,
        isPopupVisible,
        dismissPopup,
        instructionModal: {
          isOpen: modalType !== null,
          type: modalType,
          open: openInstructionModal,
          close: closeInstructionModal,
        },
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa(): PwaContextValue {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error("usePwa must be used within a <PwaProvider>");
  }
  return context;
}
