import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { ItemCard } from "@/components/cards/ItemCard";
import { getRecentlyFoundItems } from "@/lib/data/items";
import { getCurrentUser } from "@/lib/auth/demo-auth";
import { ArrowRight, ShieldCheck } from "lucide-react";

export const revalidate = 0; // Fresh data on every visit

const CAMPUS_ZONES = [
  { label: "All Zones", query: "" },
  { label: "Admin Block", query: "Admin Block" },
  { label: "Main Building", query: "Main Building" },
  { label: "Class Blocks", query: "Class Block" },
  { label: "Labs & Library", query: "Lab" },
];

export default async function HomePage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login");
  }

  const recentlyFound = await getRecentlyFoundItems(5);
  const firstName = currentUser.name.split(" ")[0];

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      {/* Smart Top App Bar with brand, admin pill, and profile avatar */}
      <TopAppBar
        variant="brand"
        actions={
          <div className="flex items-center gap-2.5">
            {currentUser.role === "admin" && (
              <Link
                href="/admin"
                className="px-3 py-1 rounded-full bg-zinc-900 hover:bg-black text-white text-xs font-bold tracking-wide transition-all active:scale-95 shadow-subtle"
                title="Campus Security Admin Dashboard"
              >
                ADMIN
              </Link>
            )}
            <Link
              href="/profile"
              className="w-9 h-9 rounded-full bg-zinc-900 text-white flex items-center justify-center text-xs sm:text-sm font-bold tracking-tight hover:opacity-90 active:scale-95 transition-all shadow-subtle"
              title={`${currentUser.name} (${currentUser.role})`}
            >
              {currentUser.avatarInitials || firstName.slice(0, 2).toUpperCase()}
            </Link>
          </div>
        }
      />

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 md:py-8 flex flex-col gap-6 md:gap-8 flex-1 pb-28 sm:pb-16 md:pb-12">
        {/* User Institutional Greeting */}
        <section className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-900 inline-block animate-pulse shadow-sm" />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900">
              Hello, {firstName}
            </h1>
          </div>
          <p className="text-sm sm:text-base text-zinc-600 font-medium tracking-tight">
            {currentUser.department || "Student Member"} • Christ College of Engineering
          </p>
        </section>

        {/* Dual Primary Action CTAs */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4" aria-label="Quick Actions">
          <Link
            href="/report/lost"
            className="flex items-center justify-between p-4 sm:p-5 bg-[#1A1A1A] hover:bg-black text-white rounded-2xl shadow-subtle transition-all duration-150 active:scale-[0.99] group"
          >
            <div className="flex flex-col gap-1">
              <span className="font-bold text-base sm:text-lg tracking-tight">Report a lost item</span>
              <span className="text-xs sm:text-sm text-zinc-300">Publish notice across campus</span>
            </div>
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 flex items-center justify-center text-white group-hover:translate-x-1 transition-transform">
              <ArrowRight className="w-4.5 h-4.5" />
            </div>
          </Link>

          <Link
            href="/report/found"
            className="flex items-center justify-between p-4 sm:p-5 bg-white hover:bg-zinc-50 border border-zinc-200/90 text-zinc-900 rounded-2xl shadow-subtle transition-all duration-150 active:scale-[0.99] group"
          >
            <div className="flex flex-col gap-1">
              <span className="font-bold text-base sm:text-lg tracking-tight">Found an item</span>
              <span className="text-xs sm:text-sm text-zinc-600">Hand over or log recovery</span>
            </div>
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-900 group-hover:translate-x-1 transition-transform">
              <ArrowRight className="w-4.5 h-4.5" />
            </div>
          </Link>
        </section>

        {/* Campus Zones Quick Filter */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
              Campus Zones
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
            {CAMPUS_ZONES.map((zone, idx) => (
              <Link
                key={zone.label}
                href={zone.query ? `/browse?q=${encodeURIComponent(zone.query)}` : "/browse"}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap active:scale-95 transition-all shadow-subtle ${
                  idx === 0
                    ? "bg-[#1A1A1A] text-white"
                    : "bg-white text-zinc-700 border border-zinc-200/90 hover:border-zinc-300 hover:text-zinc-900"
                }`}
              >
                {zone.label}
              </Link>
            ))}
          </div>
        </section>

        {/* Recent Discoveries Feed */}
        <section aria-labelledby="recent-discoveries-heading" className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <h2
              id="recent-discoveries-heading"
              className="text-sm sm:text-base font-bold tracking-tight text-zinc-900"
            >
              Recent Discoveries
            </h2>
            <Link
              href="/browse"
              className="text-xs sm:text-sm font-bold text-zinc-900 hover:text-black underline underline-offset-4 decoration-zinc-300 transition-colors"
            >
              See all
            </Link>
          </div>

          {recentlyFound.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white border border-zinc-200/90 text-sm text-zinc-500 shadow-subtle">
              No recent found items reported on campus.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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

        {/* Institutional Security Notice */}
        <section className="mt-auto pt-2">
          <div className="p-4 rounded-2xl bg-zinc-100/90 border border-zinc-200/80 flex items-start gap-3 text-zinc-700 shadow-subtle">
            <ShieldCheck className="w-5 h-5 text-zinc-800 flex-shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm leading-relaxed">
              Verified claims are routed through the Student Welfare Office (Admin 102). Physical verification required before property handover.
            </p>
          </div>
        </section>
      </main>

      {/* WhatsApp-Inspired Mobile Bottom Dock */}
      <BottomNav />
    </div>
  );
}
