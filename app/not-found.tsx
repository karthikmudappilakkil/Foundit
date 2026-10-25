import React from "react";
import Link from "next/link";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { Button } from "@/components/ui/Button";
import { FileQuestion, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar title="Not Found" variant="subpage" showBack backHref="/" />

      <main className="p-6 flex flex-col items-center justify-center text-center flex-1 gap-4">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
          <FileQuestion className="w-8 h-8" />
        </div>

        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          Item Not Found
        </h1>

        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          The item you are looking for does not exist, has an invalid identifier, or was removed by campus administrators.
        </p>

        <div className="pt-4 w-full max-w-xs">
          <Link href="/browse" className="block w-full">
            <Button variant="primary" fullWidth size="md">
              <ArrowLeft className="w-4 h-4 mr-2" />
              <span>Back to Browse</span>
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
