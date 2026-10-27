import React from "react";
import Link from "next/link";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { ItemCard } from "@/components/cards/ItemCard";
import { getRecentlyFoundItems } from "@/lib/data/items";
import { getCurrentUser } from "@/lib/auth/demo-auth";
import { AlertCircle, CheckCircle2, UserCircle, Wrench } from "lucide-react";

export const revalidate = 0; // Ensure fresh data on every visit

export default async function HomePage() {
  const [recentlyFound, currentUser] = await Promise.all([
    getRecentlyFoundItems(4),
    getCurrentUser(),
  ]);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* Top App Bar matching Screen 2 */}
      <TopAppBar
        variant="brand"
        actions={
          <div className="flex items-center gap-1.5">
            {currentUser?.role === "admin" && (
              <Link
                href="/admin"
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                title="Campus Security Admin Dashboard"
              >
                <span>Admin</span>
              </Link>
            )}
            <Link
              href={currentUser ? "/profile" : "/login"}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors mr-1"
              title={currentUser ? "View student profile" : "Sign in to Foundit"}
            >
              <UserCircle className="w-3.5 h-3.5 text-slate-600" />
              <span>{currentUser ? currentUser.name.split(" ")[0] : "Sign In"}</span>
            </Link>
          </div>
        }
      />

      <main className="px-4 py-3 flex flex-col gap-5 flex-1">
        {/* Campus Hero Card matching Screen 2 */}
        <section
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-50/90 via-blue-50/40 to-white p-5 border border-blue-100/70 shadow-subtle"
          aria-labelledby="hero-title"
        >
          <div className="relative z-10 flex flex-col gap-1.5 max-w-[280px]">
            <h2
              id="hero-title"
              className="text-xl font-bold tracking-tight text-slate-900 leading-snug"
            >
              Find what matters on campus
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Report, search and reclaim lost and found items — all in one place.
            </p>
          </div>

          {/* Dual Action CTAs matching Screen 2 */}
          <div className="relative z-10 grid grid-cols-2 gap-2.5 mt-5">
            <Link
              href="/report/lost"
              className="flex items-center gap-2.5 p-2.5 bg-white rounded-2xl border border-rose-100 shadow-subtle hover:bg-rose-50/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <div className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 flex-shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <span className="font-semibold text-xs text-slate-800">
                Report Lost
              </span>
            </Link>

            <Link
              href="/report/found"
              className="flex items-center gap-2.5 p-2.5 bg-white rounded-2xl border border-blue-100 shadow-subtle hover:bg-blue-50/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue"
            >
              <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-foundit-blue flex-shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="font-semibold text-xs text-slate-800">
                Report Found
              </span>
            </Link>
          </div>

          {/* Subtle background glow */}
          <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-blue-200/30 rounded-full blur-2xl pointer-events-none" />
        </section>

        {/* Recently Found Live MongoDB Feed matching Screen 2 */}
        <section aria-labelledby="recently-found-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2
              id="recently-found-heading"
              className="text-sm font-bold tracking-tight text-slate-900"
            >
              Recently Found
            </h2>
            <Link
              href="/browse"
              className="text-xs font-semibold text-foundit-blue hover:text-foundit-blue-700 transition-colors focus-visible:ring-2 focus-visible:ring-foundit-blue rounded"
            >
              See all
            </Link>
          </div>

          {recentlyFound.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
              No recent found items reported on campus.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {recentlyFound.map((item) => (
                <ItemCard
                  key={item.id}
                  id={item.id}
                  name={item.name}
                  category={item.category}
                  subtitle={`Found · ${item.location}`}
                  dateOrTime={item.relativeTime}
                  href={`/items/${item.id}`}
                />
              ))}
            </div>
          )}
        </section>

        {/* Development Navigation Link */}
        <div className="mt-auto pt-4 pb-2 flex justify-center">
          <Link
            href="/dev/components"
            className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-600 transition-colors"
          >
            <Wrench className="w-3 h-3" />
            <span>Developer Component Gallery</span>
          </Link>
        </div>
      </main>

      {/* Mobile Bottom Dock */}
      <BottomNav />
    </div>
  );
}
