"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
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
  isStandalone: boolean;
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
  // Deployed update lifecycle controls
  isUpdateAvailable: boolean;
  isUpdateToastDismissed: boolean;
  dismissUpdateToast: () => void;
  applyUpdate: () => void;
}

const DISMISSAL_KEY = "foundit_pwa_dismissed_until";
const DISMISSAL_DAYS = 14;

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Real-time standalone detection: is the user actively in the installed PWA window?
  const [isStandalone, setIsStandalone] = useState(false);
  // Session-only install state: tracks if user just installed during THIS active tab session
  const [justInstalled, setJustInstalled] = useState(false);

  const [isPopupVisible, setIsPopupVisible] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatform>("other");
  const [isIOS, setIsIOS] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);
  const [isIOSOther, setIsIOSOther] = useState(false);
  const [modalType, setModalType] = useState<
    "ios-safari" | "ios-other" | "browser-menu" | null
  >(null);

  // Update lifecycle state
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isUpdateToastDismissed, setIsUpdateToastDismissed] = useState(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  // Installed is true if running in standalone mode OR if user installed during this active session.
  // CRITICAL: We NEVER persist an "installed" flag in localStorage because browser APIs cannot detect
  // when a user subsequently uninstalls the app from their home screen.
  const isInstalled = isStandalone || justInstalled;

  // Initialize environment, detect standalone state, platform, and service worker update lifecycle
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Proactively purge any legacy persistent installed flag from previous versions
    try {
      localStorage.removeItem("foundit_pwa_installed");
    } catch {
      // Safe storage access fallback
    }

    // 2. Detect if actively running in standalone PWA window
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
          true ||
        document.referrer.includes("android-app://");

      setIsStandalone(isStandaloneMode);
      return isStandaloneMode;
    };

    checkStandalone();

    // 3. Platform Detection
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

    // 4. Register Service Worker with safe update detection and lifecycle handling
    if ("serviceWorker" in navigator) {
      const registerSW = () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            swRegRef.current = reg;

            // Check if there is already a waiting worker waiting to activate
            if (reg.waiting && navigator.serviceWorker.controller) {
              setWaitingWorker(reg.waiting);
              setIsUpdateAvailable(true);
            }

            // Listen for new service worker installation
            reg.addEventListener("updatefound", () => {
              const newWorker = reg.installing;
              if (!newWorker) return;

              newWorker.addEventListener("statechange", () => {
                // If installed and an existing controller is already managing clients,
                // a new version is waiting for activation
                if (
                  newWorker.state === "installed" &&
                  navigator.serviceWorker.controller
                ) {
                  setWaitingWorker(newWorker);
                  setIsUpdateAvailable(true);
                }
              });
            });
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

    // Periodic and visibility-based update checks
    const triggerUpdateCheck = () => {
      swRegRef.current?.update().catch(() => {});
    };

    const updateInterval = setInterval(triggerUpdateCheck, 60 * 60 * 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerUpdateCheck();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // 5. Capture native beforeinstallprompt (single listener)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt
    );

    // 6. Listen for successful installation (session runtime only)
    const handleAppInstalled = () => {
      // Set session runtime state — NOT persistent in localStorage!
      // If the user uninstalls later and opens browser again, fresh session starts with false.
      setJustInstalled(true);
      setIsPopupVisible(false);
      setDeferredPrompt(null);
      setModalType(null);
    };

    window.addEventListener("appinstalled", handleAppInstalled);

    // 7. Listen to display-mode changes (e.g. user moves window into standalone or vice-versa)
    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches);
      if (e.matches) {
        setIsPopupVisible(false);
      }
    };
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleDisplayModeChange);
    }

    return () => {
      clearInterval(updateInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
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

  // Safe update activation: User explicitly accepts update
  const applyUpdate = useCallback(() => {
    let refreshing = false;
    const handleControllerChange = () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    };

    navigator.serviceWorker?.addEventListener(
      "controllerchange",
      handleControllerChange,
      { once: true }
    );

    const targetWorker = waitingWorker || swRegRef.current?.waiting;
    if (targetWorker) {
      targetWorker.postMessage({ type: "SKIP_WAITING" });
    } else {
      navigator.serviceWorker?.getRegistration().then((reg) => {
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        } else {
          window.location.reload();
        }
      });
    }
  }, [waitingWorker]);

  const dismissUpdateToast = useCallback(() => {
    setIsUpdateToastDismissed(true);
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
          setJustInstalled(true);
          setIsPopupVisible(false);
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
        isStandalone,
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
        isUpdateAvailable,
        isUpdateToastDismissed,
        dismissUpdateToast,
        applyUpdate,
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
