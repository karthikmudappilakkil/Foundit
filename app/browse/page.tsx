"use client";

import React, { useState, useEffect, useTransition, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { FilterPills } from "@/components/ui/FilterPills";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ItemCard } from "@/components/cards/ItemCard";
import { Input } from "@/components/ui/Input";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { ItemGridSkeleton } from "@/components/ui/Skeleton";
import { Search, SlidersHorizontal, AlertCircle, PackageSearch, Plus } from "lucide-react";
import { SerializedItem } from "@/lib/data/items";

const filterOptions = [
  { id: "all", label: "All Items" },
  { id: "electronics", label: "Electronics" },
  { id: "accessories", label: "Accessories" },
  { id: "id_cards", label: "ID Cards" },
  { id: "keys", label: "Keys" },
  { id: "wallets", label: "Wallets" },
  { id: "water_bottles", label: "Bottles" },
  { id: "books", label: "Books & Notes" },
];

function BrowseContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialCategory = searchParams.get("category") || "all";

  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedType, setSelectedType] = useState<"all" | "found" | "lost">("all");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [items, setItems] = useState<SerializedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Fetch items from the server-side API with live search, category filtering, and item type
  const fetchItems = async (
    cat: string,
    query: string,
    type: "all" | "found" | "lost"
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (cat !== "all") params.set("category", cat);
      if (query.trim()) params.set("q", query.trim());
      if (type !== "all") params.set("type", type);

      const res = await fetch(`/api/items?${params.toString()}`);
      if (res.status === 401) {
        window.location.href = `/login?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to load items: HTTP ${res.status}`);
      }

      const data = await res.json();
      setItems(data.items || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load items from server");
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load and filter change
  useEffect(() => {
    const handler = setTimeout(() => {
      startTransition(() => {
        fetchItems(selectedCategory, searchQuery, selectedType);
      });
    }, 200);

    return () => clearTimeout(handler);
  }, [selectedCategory, searchQuery, selectedType]);

  const handleRefresh = async () => {
    await fetchItems(selectedCategory, searchQuery, selectedType);
  };

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar title="Search Registry" variant="title" />

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5 flex-1 pb-28 sm:pb-16 md:pb-12">
        <PullToRefresh onRefresh={handleRefresh}>
          <div className="flex flex-col gap-4 sm:gap-5">
            {/* Search & Type Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search keywords, items, or locations..."
                  leftIcon={<Search className="w-4.5 h-4.5 text-zinc-400" />}
                  rightIcon={
                    (selectedCategory !== "all" || searchQuery || selectedType !== "all") ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory("all");
                          setSearchQuery("");
                          setSelectedType("all");
                        }}
                        className="p-1.5 hover:bg-zinc-100 rounded-lg text-zinc-400 hover:text-zinc-800 transition-colors"
                        title="Reset filters"
                        aria-label="Reset search filters"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                      </button>
                    ) : undefined
                  }
                  aria-label="Search items by name, description, or campus location"
                />
              </div>

              {/* Type Toggle: All, Found, Lost */}
              <div className="sm:w-72 flex-shrink-0">
                <SegmentedControl<"all" | "found" | "lost">
                  size="sm"
                  options={[
                    { id: "all", label: "All Items" },
                    { id: "found", label: "Found Only" },
                    { id: "lost", label: "Lost Only" },
                  ]}
                  value={selectedType}
                  onChange={setSelectedType}
                />
              </div>
            </div>

            {/* Category Filter Pills */}
            <FilterPills
              options={filterOptions}
              selectedId={selectedCategory}
              onSelect={setSelectedCategory}
            />

            {/* Results Counter */}
            <div className="flex items-center justify-between text-xs sm:text-sm text-zinc-500 font-medium px-1">
              <span>
                {isLoading
                  ? "Scanning registry..."
                  : `${items.length} ${items.length === 1 ? "record" : "records"} found`}
              </span>
              {selectedCategory !== "all" && (
                <span className="font-bold text-zinc-800 capitalize">
                  {selectedCategory.replace(/_/g, " ")}
                </span>
              )}
            </div>

            {/* Content Area: Skeleton Loading, Error, Empty, or Item List */}
            {isLoading ? (
              <ItemGridSkeleton count={6} />
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-12 px-5 rounded-2xl bg-zinc-100 border border-zinc-200 text-center gap-2.5 text-zinc-800 shadow-subtle">
                <AlertCircle className="w-5 h-5 text-zinc-900" />
                <span className="text-sm font-bold">{error}</span>
                <button
                  type="button"
                  onClick={() => fetchItems(selectedCategory, searchQuery, selectedType)}
                  className="mt-2 text-xs sm:text-sm font-bold text-zinc-900 underline hover:text-black"
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3.5 rounded-2xl bg-white border border-zinc-200 shadow-subtle mt-1">
                <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 shadow-subtle">
                  <PackageSearch className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-base font-bold text-zinc-900">
                    No matching records found
                  </span>
                  <p className="text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed">
                    We couldn&apos;t find any records matching your search query. Try broadening your keywords, clearing filters, or filing a new report.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 mt-2 flex-wrap justify-center">
                  {(selectedCategory !== "all" || searchQuery || selectedType !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory("all");
                        setSearchQuery("");
                        setSelectedType("all");
                      }}
                      className="px-4 py-2 text-xs sm:text-sm font-bold bg-zinc-100 text-zinc-800 rounded-xl hover:bg-zinc-200 border border-zinc-200 transition-colors"
                    >
                      Clear all filters
                    </button>
                  )}
                  <Link
                    href="/report/lost"
                    className="px-4 py-2 text-xs sm:text-sm font-bold bg-zinc-900 text-white rounded-xl hover:bg-black transition-colors"
                  >
                    Report a lost item
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-6">
                {items.map((item) => (
                  <ItemCard
                    key={item.id}
                    id={item.id}
                    name={item.name}
                    category={item.category}
                    subtitle={`${item.type === "found" ? "Found" : "Lost"} · ${item.location}`}
                    dateOrTime={item.relativeTime}
                    href={`/items/${item.id}`}
                  />
                ))}
              </div>
            )}
          </div>
        </PullToRefresh>

        {/* Mobile Floating Action Button (FAB) for quick reporting */}
        <div className="md:hidden fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] right-4 z-40">
          <Link
            href="/report/lost"
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-zinc-900 text-white text-xs sm:text-sm font-bold shadow-float hover:bg-black active:scale-95 transition-all"
            aria-label="Report a lost item"
          >
            <Plus className="w-4 h-4" />
            <span>Report</span>
          </Link>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col min-h-screen bg-zinc-50/50">
          <TopAppBar title="Search Registry" variant="title" />
          <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4 flex-1">
            <ItemGridSkeleton count={6} />
          </main>
          <BottomNav />
        </div>
      }
    >
      <BrowseContent />
    </Suspense>
  );
}
