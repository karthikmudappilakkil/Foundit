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
    // Log the error securely without exposing credentials or sensitive details
    console.error("Application error captured by boundary:", error.message);
  }, [error]);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar variant="brand" />

      <main className="p-6 flex flex-col items-center justify-center text-center flex-1 gap-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shadow-subtle">
          <AlertCircle className="w-8 h-8" />
        </div>

        <div className="flex flex-col gap-2 max-w-xs">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Service Temporarily Unavailable
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            We encountered a temporary issue while loading campus lost and found records. Your account and claims remain secure.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 w-full max-w-xs pt-2">
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center font-semibold rounded-2xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:ring-offset-2 active:scale-[0.99] py-3 px-5 text-sm bg-foundit-blue text-white hover:bg-foundit-blue-700 shadow-sm w-full gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/browse"
            className="inline-flex items-center justify-center font-semibold rounded-2xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 active:scale-[0.99] py-3 px-5 text-sm bg-slate-100 text-slate-700 hover:bg-slate-200 w-full gap-2"
          >
            <Search className="w-4 h-4" />
            <span>Browse Items</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center justify-center font-semibold rounded-2xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 active:scale-[0.99] py-2.5 px-5 text-xs text-slate-500 hover:text-slate-700 w-full gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Campus Home</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
