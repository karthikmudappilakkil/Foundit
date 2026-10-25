"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ItemCard } from "@/components/cards/ItemCard";
import { Button } from "@/components/ui/Button";
import {
  Loader2,
  PackageSearch,
  Bell,
  CheckCheck,
  PlusCircle,
  Search,
  ExternalLink,
  LogIn,
  AlertCircle,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/utils/format";

function ActivityContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as any) || "reports";

  const [activeTab, setActiveTab] = useState<"reports" | "claims" | "notifications">(
    initialTab === "notifications" ? "notifications" : initialTab === "claims" ? "claims" : "reports"
  );

  const [reports, setReports] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [isUpdatingNotification, setIsUpdatingNotification] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadActivityData = async () => {
    setIsLoading(true);
    setError(null);
    setIsUnauthenticated(false);

    try {
      const [reportsRes, claimsRes, notifsRes] = await Promise.all([
        fetch("/api/reports/my"),
        fetch("/api/claims"),
        fetch("/api/notifications"),
      ]);

      // Distinguish unauthenticated visitors from genuine empty activity
      if (reportsRes.status === 401 || claimsRes.status === 401 || notifsRes.status === 401) {
        setIsUnauthenticated(true);
        setIsLoading(false);
        return;
      }

      // Handle genuine non-401 server errors
      if (!reportsRes.ok || !claimsRes.ok || !notifsRes.ok) {
        const failedRes = !reportsRes.ok ? reportsRes : !claimsRes.ok ? claimsRes : notifsRes;
        let errMsg = `Failed to load activity data (HTTP ${failedRes.status})`;
        try {
          const errData = await failedRes.json();
          if (errData?.error) errMsg = errData.error;
        } catch {}
        setError(errMsg);
        setIsLoading(false);
        return;
      }

      const [reportsData, claimsData, notifsData] = await Promise.all([
        reportsRes.json(),
        claimsRes.json(),
        notifsRes.json(),
      ]);

      setReports(reportsData.items || []);
      setClaims(claimsData.claims || []);
      setNotifications(notifsData.notifications || []);
      setUnreadNotificationsCount(notifsData.unreadCount || 0);
    } catch (err: any) {
      setError(err?.message || "Failed to load activity data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadActivityData();
  }, []);

  const markNotificationRead = async (id: string) => {
    setIsUpdatingNotification(id);
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // Non-blocking error
    } finally {
      setIsUpdatingNotification(null);
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadNotificationsCount(0);
      }
    } catch {
      // Non-blocking error
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar
        title="My Activity"
        variant="title"
        unreadNotificationsCount={unreadNotificationsCount}
      />

      <main className="px-4 py-3 flex flex-col gap-4 flex-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
            <span className="text-xs">Loading activity records...</span>
          </div>
        ) : isUnauthenticated ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-4 rounded-3xl bg-slate-50 border border-slate-100 mt-2 shadow-subtle">
            <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-foundit-blue shadow-subtle">
              <LogIn className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1.5 max-w-sm">
              <h2 className="text-base font-bold text-slate-900">
                Sign in to view your activity
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Log in with your Google or campus account to track your reported lost and found items, check ownership claims, and receive status alerts.
              </p>
            </div>
            <div className="pt-2 w-full max-w-xs">
              <Link href="/login?returnUrl=/activity" className="block w-full">
                <Button variant="primary" fullWidth size="md">
                  Sign In to Continue
                </Button>
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-col items-center gap-2 text-center my-4">
            <div className="flex items-center gap-2 font-semibold text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>Unable to load activity</span>
            </div>
            <p className="text-rose-700">{error}</p>
            <button
              type="button"
              onClick={() => loadActivityData()}
              className="mt-1 px-3 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg font-medium text-xs transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : (
          <>
            {/* Segmented Control with Live Counts matching Screen 8 */}
            <SegmentedControl
              options={[
                { id: "reports", label: "My Reports", count: reports.length },
                { id: "claims", label: "My Claims", count: claims.length },
                {
                  id: "notifications",
                  label: "Alerts",
                  count: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
                },
              ]}
              value={activeTab}
              onChange={(val) => setActiveTab(val as any)}
            />

            {activeTab === "reports" ? (
          reports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-4 rounded-2xl bg-slate-50 border border-slate-100 mt-2">
              <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-foundit-blue">
                <PackageSearch className="w-6 h-6" />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold text-slate-900">
                  No reports submitted yet
                </span>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  Lost something on campus, or found someone else&apos;s item? Report it to help get it back.
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1 w-full max-w-xs">
                <Link href="/report/lost" className="flex-1">
                  <Button variant="secondary" size="sm" fullWidth>
                    Report Lost
                  </Button>
                </Link>
                <Link href="/report/found" className="flex-1">
                  <Button variant="primary" size="sm" fullWidth>
                    Report Found
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {reports.map((item) => (
                <ItemCard
                  key={item.id}
                  id={item.id}
                  name={`${item.type === "found" ? "Found" : "Lost"} - ${item.name}`}
                  category={item.category}
                  subtitle={item.location}
                  dateOrTime={item.relativeTime}
                  status={item.status}
                />
              ))}
            </div>
          )
        ) : activeTab === "claims" ? (
          claims.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-4 rounded-2xl bg-slate-50 border border-slate-100 mt-2">
              <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-foundit-blue">
                <PackageSearch className="w-6 h-6" />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold text-slate-900">
                  No ownership claims yet
                </span>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  When you submit ownership claims on found items, you can track verification progress right here.
                </p>
              </div>
              <div className="pt-1 w-full max-w-xs">
                <Link href="/browse" className="w-full">
                  <Button variant="primary" size="sm" fullWidth>
                    <Search className="w-3.5 h-3.5 mr-1.5" />
                    Browse Found Items
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {claims.map((claim) => (
                <ItemCard
                  key={claim.id}
                  id={claim.itemId}
                  name={`Claim · ${claim.itemName}`}
                  category={claim.category}
                  subtitle={claim.location}
                  dateOrTime={new Date(claim.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                  status={claim.status}
                />
              ))}
            </div>
          )
        ) : (
          /* Notifications Tab */
          <div className="flex flex-col gap-3">
            {notifications.length > 0 && unreadNotificationsCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  id="mark-all-read-btn"
                  onClick={markAllNotificationsRead}
                  className="flex items-center gap-1.5 text-xs font-semibold text-foundit-blue hover:text-foundit-blue-700 px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all as read
                </button>
              </div>
            )}

            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3 rounded-2xl bg-slate-50 border border-slate-100 mt-2">
                <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-foundit-blue">
                  <Bell className="w-6 h-6" />
                </div>
                <span className="text-sm font-semibold text-slate-900">
                  All caught up!
                </span>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  You will receive personal notifications when your reports are registered or when an admin reviews your claims.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex flex-col p-3.5 rounded-2xl border transition-all ${
                      n.isRead
                        ? "bg-white border-slate-200/80"
                        : "bg-blue-50/40 border-blue-200 shadow-subtle"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                            n.isRead ? "bg-transparent" : "bg-foundit-blue"
                          }`}
                        />
                        <div className="flex flex-col min-w-0">
                          <span
                            className={`text-xs font-semibold truncate ${
                              n.isRead ? "text-slate-800" : "text-slate-900 font-bold"
                            }`}
                          >
                            {n.title}
                          </span>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                      </div>

                      <span className="text-[10px] text-slate-400 whitespace-nowrap flex-shrink-0">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-slate-100">
                      {n.link && (
                        <Link
                          href={n.link}
                          className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-foundit-blue px-2 py-1 rounded hover:bg-slate-100"
                        >
                          View Details
                          <ExternalLink className="w-3 h-3 ml-0.5" />
                        </Link>
                      )}

                      {!n.isRead && (
                        <button
                          type="button"
                          id={`mark-read-btn-${n.id}`}
                          onClick={() => markNotificationRead(n.id)}
                          disabled={isUpdatingNotification === n.id}
                          className="text-[11px] font-semibold text-foundit-blue hover:text-foundit-blue-700 px-2 py-1 rounded hover:bg-blue-50"
                        >
                          {isUpdatingNotification === n.id ? "Updating..." : "Mark Read"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </>
    )}
  </main>

      <BottomNav />
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-screen bg-white">
          <Loader2 className="w-8 h-8 animate-spin text-foundit-blue" />
        </div>
      }
    >
      <ActivityContent />
    </Suspense>
  );
}
