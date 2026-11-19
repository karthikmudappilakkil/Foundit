"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Loader2, ArrowDown } from "lucide-react";

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  className = "",
  disabled = false,
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const isPulling = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const THRESHOLD = 52; // Trigger threshold in pixels
  const MAX_PULL = 75; // Maximum pull distance

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || isRefreshing) return;
    // Only allow pull-to-refresh when scrolled to top
    if (window.scrollY <= 2) {
      startY.current = e.touches[0].clientY;
      isPulling.current = true;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isPulling.current || startY.current === null || disabled || isRefreshing) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - startY.current;

    if (diff > 0 && window.scrollY <= 2) {
      // Apply elastic dampening curve
      const distance = Math.min(MAX_PULL, diff * 0.4);
      setPullDistance(distance);
    } else {
      setPullDistance(0);
      isPulling.current = false;
    }
  };

  const handleTouchEnd = async () => {
    if (!isPulling.current || disabled) return;
    isPulling.current = false;
    startY.current = null;

    if (pullDistance >= THRESHOLD && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(THRESHOLD);

      // Subtle tactile vibration feedback if supported
      if (typeof window !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(12);
        } catch {}
      }

      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative ${className}`}
    >
      {/* Pull Indicator */}
      <div
        className="flex items-center justify-center overflow-hidden transition-all duration-200 pointer-events-none select-none"
        style={{
          height: `${pullDistance}px`,
          opacity: pullDistance > 10 ? Math.min(1, pullDistance / THRESHOLD) : 0,
        }}
        aria-hidden="true"
      >
        <div className="w-8 h-8 rounded-full bg-white border border-zinc-200 shadow-float flex items-center justify-center text-zinc-800">
          {isRefreshing ? (
            <Loader2 className="w-4 h-4 animate-spin text-zinc-900" />
          ) : (
            <ArrowDown
              className="w-4 h-4 text-zinc-700 transition-transform duration-150"
              style={{
                transform: `rotate(${pullDistance >= THRESHOLD ? 180 : 0}deg)`,
              }}
            />
          )}
        </div>
      </div>

      {children}
    </div>
  );
};
