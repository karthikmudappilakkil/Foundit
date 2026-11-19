"use client";

import React, { useState, useEffect, useTransition, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { FilterPills } from "@/components/ui/FilterPills";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ItemCard } from "@/components/cards/ItemCard";
import { Input } from "@/components/ui/Input";
import { Search, SlidersHorizontal, Loader2, AlertCircle, PackageSearch } from "lucide-react";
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

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar title="Search Registry" variant="title" />

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-4 sm:gap-5 flex-1 pb-24 md:pb-12">
        {/* Search & Type Controls matching minimalist design */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search keywords, items, or locations..."
              leftIcon={<Search className="w-4 h-4 text-zinc-400" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setSearchQuery("");
                    setSelectedType("all");
                  }}
                  className="p-1 hover:bg-zinc-100 rounded text-zinc-400 hover:text-zinc-700 transition-colors"
                  title="Reset filters"
                  aria-label="Reset search filters"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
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
        <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1 pt-0.5">
          <span>
            {isLoading
              ? "Scanning registry..."
              : `${items.length} ${items.length === 1 ? "record" : "records"} found`}
          </span>
          {selectedCategory !== "all" && (
            <span className="font-semibold text-zinc-700 capitalize">
              {selectedCategory.replace(/_/g, " ")}
            </span>
          )}
        </div>

        {/* Content Area: Loading, Error, Empty, or Item List */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-700" />
            <span className="text-xs">Fetching campus registry records...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 rounded-2xl bg-zinc-100 border border-zinc-200 text-center gap-2 text-zinc-700">
            <AlertCircle className="w-5 h-5 text-zinc-800" />
            <span className="text-xs font-semibold">{error}</span>
            <button
              type="button"
              onClick={() => fetchItems(selectedCategory, searchQuery, selectedType)}
              className="mt-2 text-xs font-semibold text-zinc-900 underline hover:text-black"
            >
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3 rounded-2xl bg-white border border-zinc-200 mt-2">
            <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400">
              <PackageSearch className="w-5 h-5" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-zinc-900">
                No matching records
              </span>
              <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
                We couldn&apos;t find any records matching your search query. Try broader keywords or clearing filters.
              </p>
            </div>
            {(selectedCategory !== "all" || searchQuery || selectedType !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setSearchQuery("");
                  setSelectedType("all");
                }}
                className="mt-2 px-3 py-1.5 text-xs font-semibold bg-zinc-900 text-white rounded-xl hover:bg-black transition-colors"
              >
                Clear all filters
              </button>
            )}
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
      </main>

      <BottomNav />
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={
      <div className="flex flex-col min-h-screen bg-zinc-50/50">
        <TopAppBar title="Search Registry" variant="title" />
        <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex items-center justify-center flex-1">
          <Loader2 className="w-5 h-5 animate-spin text-zinc-500" />
        </main>
        <BottomNav />
      </div>
    }>
      <BrowseContent />
    </Suspense>
  );
}
