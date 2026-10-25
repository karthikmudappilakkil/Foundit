"use client";

import React, { useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { FilterPills } from "@/components/ui/FilterPills";
import { Stepper } from "@/components/ui/Stepper";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { ItemCard } from "@/components/cards/ItemCard";
import { ArrowLeft, Layers } from "lucide-react";

export default function DevComponentsPage() {
  // In production, this development-only showcase is completely disabled and returns 404
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const [activeSegment, setActiveSegment] = useState<"items" | "claims">("items");
  const [selectedPill, setSelectedPill] = useState("all");
  const [interactiveStep, setInteractiveStep] = useState(1);
  const [buttonLoading, setButtonLoading] = useState(false);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar
        title="Component Gallery"
        variant="subpage"
        showBack
        backHref="/"
        actions={
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
            Dev Only
          </span>
        }
      />

      <main className="p-4 flex flex-col gap-6">
        <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
          <Layers className="w-4 h-4 text-foundit-blue flex-shrink-0" />
          <span>
            Development-only showcase of Phase 2 reusable components and interactive states.
          </span>
        </div>

        {/* 1. Top App Bar */}
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            1. Top App Bar Variants
          </h2>
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <TopAppBar variant="brand" unreadNotificationsCount={3} />
          </div>
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <TopAppBar title="Item Details" variant="subpage" showBack />
          </div>
        </section>

        {/* 2. Neutral Category Icons */}
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            2. Neutral Category Icons (No Student Photos)
          </h2>
          <div className="flex flex-wrap gap-2 p-3 bg-white rounded-xl border border-slate-200">
            <CategoryIcon category="electronics" size="md" />
            <CategoryIcon category="smartphone" size="md" />
            <CategoryIcon category="keys" size="md" />
            <CategoryIcon category="wallets" size="md" />
            <CategoryIcon category="water_bottles" size="md" />
            <CategoryIcon category="id_cards" size="md" />
            <CategoryIcon category="books" size="md" />
            <CategoryIcon category="accessories" size="md" />
          </div>
        </section>

        {/* 3. Status Badges */}
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            3. Status Badges (Separated States)
          </h2>
          <div className="flex flex-wrap gap-2 p-3 bg-white rounded-xl border border-slate-200">
            <StatusBadge status="found" />
            <StatusBadge status="lost" />
            <StatusBadge status="active" />
            <StatusBadge status="resolved" />
            <StatusBadge status="pending" />
            <StatusBadge status="approved" />
            <StatusBadge status="rejected" />
          </div>
        </section>

        {/* 4. Item Cards */}
        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            4. Reusable Item Cards
          </h2>
          <div className="flex flex-col gap-2">
            <ItemCard
              id="preview-1"
              name="Dell XPS 13 Laptop"
              category="electronics"
              subtitle="Found · Admin Block, 2nd Floor"
              dateOrTime="5 hours ago"
              status="found"
            />
            <ItemCard
              id="preview-2"
              name="Student ID Card"
              category="id_cards"
              subtitle="Lost · Class Block"
              dateOrTime="3 Sept 2026"
              status="lost"
            />
          </div>
        </section>

        {/* 5. Stepper */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              5. Multi-Step Stepper (Step {interactiveStep})
            </h2>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={interactiveStep <= 1}
                onClick={() => setInteractiveStep(interactiveStep - 1)}
                className="px-2 py-0.5 text-xs bg-white border border-slate-200 rounded disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={interactiveStep >= 3}
                onClick={() => setInteractiveStep(interactiveStep + 1)}
                className="px-2 py-0.5 text-xs bg-white border border-slate-200 rounded disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
          <div className="p-3 bg-white rounded-xl border border-slate-200">
            <Stepper
              currentStep={interactiveStep}
              totalSteps={3}
              stepLabels={["Item Details", "Ownership Proof", "Review"]}
            />
          </div>
        </section>

        {/* 6. Form Inputs & Buttons */}
        <section className="flex flex-col gap-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            6. Form Inputs & Buttons
          </h2>
          <div className="flex flex-col gap-3 p-3.5 bg-white rounded-xl border border-slate-200">
            <Input label="Item Name" placeholder="e.g. Blue Hydroflask" />
            <Input
              label="Validation Error State"
              defaultValue="invalid_entry"
              error="Please enter a valid campus location."
            />
            <Select
              label="Category"
              options={[
                { value: "elec", label: "Electronics" },
                { value: "keys", label: "Keys" },
              ]}
            />
            <Textarea label="Description" placeholder="Provide details..." rows={2} />
            <Button
              variant="primary"
              fullWidth
              isLoading={buttonLoading}
              onClick={() => {
                setButtonLoading(true);
                setTimeout(() => setButtonLoading(false), 1200);
              }}
            >
              Test Primary Button Loading
            </Button>
          </div>
        </section>

        <div className="pt-4 pb-8">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 text-xs font-semibold text-foundit-blue hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Student Home</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
