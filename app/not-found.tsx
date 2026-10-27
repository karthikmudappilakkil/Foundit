import React from "react";
import Link from "next/link";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { Button } from "@/components/ui/Button";
import { FileQuestion, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar title="Not Found" variant="subpage" showBack backHref="/" />

      <main className="p-6 flex flex-col items-center justify-center text-center flex-1 gap-4">
        <div className="w-14 h-14 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-400">
          <FileQuestion className="w-7 h-7" />
        </div>

        <h1 className="text-lg font-bold text-zinc-900 tracking-tight">
          Item Not Found
        </h1>

        <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
          The item you are looking for does not exist in the registry or was removed by administrators.
        </p>

        <div className="pt-2 w-full max-w-xs">
          <Link href="/browse" className="block w-full">
            <Button variant="primary" fullWidth size="md">
              <ArrowLeft className="w-4 h-4 mr-2" />
              <span>Back to Registry</span>
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
