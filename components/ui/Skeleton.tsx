import React from "react";

export function ItemCardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading item record"
      className="flex items-center justify-between p-3.5 sm:p-4 bg-white rounded-2xl border border-zinc-200/90 shadow-subtle animate-pulse"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-xl bg-zinc-200/70 flex-shrink-0" />
        <div className="flex flex-col gap-2 min-w-0 flex-1 pr-2">
          <div className="h-4 w-36 sm:w-48 bg-zinc-200/80 rounded-md" />
          <div className="h-3 w-24 sm:w-32 bg-zinc-200/50 rounded-md" />
          <div className="h-2.5 w-16 bg-zinc-200/40 rounded-md" />
        </div>
      </div>
      <div className="w-16 h-6 rounded-full bg-zinc-200/60 flex-shrink-0" />
    </div>
  );
}

export function ItemGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-6">
      {Array.from({ length: count }).map((_, i) => (
        <ItemCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ActivityItemSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading activity entry"
      className="p-4 rounded-2xl bg-white border border-zinc-200/90 shadow-subtle flex items-start gap-3.5 animate-pulse"
    >
      <div className="w-10 h-10 rounded-xl bg-zinc-200/70 flex-shrink-0" />
      <div className="flex flex-col gap-2 flex-1">
        <div className="h-4 w-40 bg-zinc-200/80 rounded-md" />
        <div className="h-3 w-56 bg-zinc-200/50 rounded-md" />
        <div className="h-2.5 w-20 bg-zinc-200/40 rounded-md mt-1" />
      </div>
    </div>
  );
}
