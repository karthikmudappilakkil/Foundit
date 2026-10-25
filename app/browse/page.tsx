"use client";

import React, { useState, useEffect, useTransition } from "react";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { FilterPills } from "@/components/ui/FilterPills";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ItemCard } from "@/components/cards/ItemCard";
import { Input } from "@/components/ui/Input";
import { Search, SlidersHorizontal, Loader2, AlertCircle, PackageSearch } from "lucide-react";
import { SerializedItem } from "@/lib/data/items";

const filterOptions = [
  { id: "all", label: "All" },
  { id: "electronics", label: "Electronics" },
  { id: "accessories", label: "Accessories" },
  { id: "id_cards", label: "ID Cards" },
  { id: "keys", label: "Keys" },
  { id: "wallets", label: "Wallets" },
  { id: "water_bottles", label: "Water Bottles" },
  { id: "books", label: "Books" },
];

export default function BrowsePage() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedType, setSelectedType] = useState<"all" | "found" | "lost">("all");
  const [searchQuery, setSearchQuery] = useState("");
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
    <div className="flex flex-col min-h-screen bg-white">
      {/* Top App Bar matching Screen 3 */}
      <TopAppBar title="Browse" variant="title" />

      <main className="px-4 py-3 flex flex-col gap-3 flex-1">
        {/* Search Input matching Screen 3 */}
        <div className="relative flex items-center">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for lost or found items..."
            leftIcon={<Search className="w-4 h-4 text-slate-400" />}
            rightIcon={
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  setSearchQuery("");
                  setSelectedType("all");
                }}
                className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue"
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

        {/* Category Filter Pills matching Screen 3 */}
        <FilterPills
          options={filterOptions}
          selectedId={selectedCategory}
          onSelect={setSelectedCategory}
        />

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-slate-400 px-1 pt-1">
          <span>
            {isLoading
              ? "Searching campus listings..."
              : `${items.length} item${items.length === 1 ? "" : "s"} found`}
          </span>
          {selectedCategory !== "all" && (
            <span className="font-medium text-foundit-blue capitalize">
              Category: {selectedCategory.replace(/_/g, " ")}
            </span>
          )}
        </div>

        {/* Content Area: Loading, Error, Empty, or Item List */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
            <span className="text-xs">Fetching campus lost & found records...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 rounded-2xl bg-rose-50 border border-rose-100 text-center gap-2 text-rose-700">
            <AlertCircle className="w-6 h-6 text-rose-500" />
            <span className="text-xs font-semibold">{error}</span>
            <button
              type="button"
              onClick={() => fetchItems(selectedCategory, searchQuery, selectedType)}
              className="mt-2 text-xs font-semibold text-rose-800 underline hover:text-rose-900"
            >
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3 rounded-2xl bg-slate-50 border border-slate-100 mt-2">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
              <PackageSearch className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-slate-800">
                No matching items found
              </span>
              <p className="text-xs text-slate-500 max-w-xs">
                We couldn&apos;t find any active reports matching your search. Try searching for a different keyword or resetting your category filter.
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
                className="mt-2 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 pb-4">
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

      {/* Mobile Bottom Dock */}
      <BottomNav />
    </div>
  );
}
