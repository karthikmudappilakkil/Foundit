"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { AlertCircle, RefreshCw, Home, Search } from "lucide-react";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("Application error captured by boundary:", error.message);
  }, [error]);

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar variant="brand" />

      <main className="p-6 flex flex-col items-center justify-center text-center flex-1 gap-5">
        <div className="w-14 h-14 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700 shadow-subtle">
          <AlertCircle className="w-7 h-7" />
        </div>

        <div className="flex flex-col gap-1.5 max-w-xs">
          <h1 className="text-lg font-bold text-zinc-900 tracking-tight">
            Service Temporarily Unavailable
          </h1>
          <p className="text-xs text-zinc-500 leading-relaxed">
            We encountered a temporary issue while retrieving campus records. Your account and claims remain secure.
          </p>
        </div>

        <div className="flex flex-col gap-2 w-full max-w-xs pt-2">
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center font-semibold rounded-xl transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900 py-3 px-5 text-xs bg-[#1A1A1A] text-white hover:bg-black w-full gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>

          <Link
            href="/browse"
            className="inline-flex items-center justify-center font-semibold rounded-xl transition-all border border-zinc-200 py-2.5 px-5 text-xs bg-white text-zinc-700 hover:bg-zinc-50 w-full gap-2"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Browse Registry</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center justify-center font-semibold rounded-xl transition-all py-2 px-5 text-xs text-zinc-500 hover:text-zinc-800 w-full gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Dashboard</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
