"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ItemCard } from "@/components/cards/ItemCard";
import { Button } from "@/components/ui/Button";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { ItemGridSkeleton, ActivityItemSkeleton } from "@/components/ui/Skeleton";
import {
  PackageSearch,
  Bell,
  CheckCheck,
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

      if (reportsRes.status === 401 || claimsRes.status === 401 || notifsRes.status === 401) {
        window.location.href = `/login?returnUrl=${encodeURIComponent("/activity")}`;
        return;
      }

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

  const handleRefresh = async () => {
    await loadActivityData();
  };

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
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar
        title="Activity"
        variant="title"
        unreadNotificationsCount={unreadNotificationsCount}
      />

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-4 sm:gap-6 flex-1 pb-28 sm:pb-16 md:pb-12">
        <PullToRefresh onRefresh={handleRefresh}>
          {isLoading ? (
            <div className="flex flex-col gap-4">
              <div className="h-10 w-full bg-zinc-200/60 rounded-2xl animate-pulse" />
              <ItemGridSkeleton count={4} />
            </div>
          ) : isUnauthenticated ? (
            <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-4 rounded-2xl bg-white border border-zinc-200 mt-2 shadow-subtle">
              <div className="w-14 h-14 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-800 shadow-subtle">
                <LogIn className="w-7 h-7" />
              </div>
              <div className="flex flex-col gap-1.5 max-w-sm">
                <h2 className="text-base font-bold text-zinc-900">
                  Sign in required
                </h2>
                <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                  Log in to track your reported lost and found items, review ownership claims, and receive alerts.
                </p>
              </div>
              <div className="pt-2 w-full max-w-xs">
                <Link href="/login?returnUrl=/activity" className="block w-full">
                  <Button variant="primary" fullWidth size="md">
                    Sign In
                  </Button>
                </Link>
              </div>
            </div>
          ) : error ? (
            <div className="p-5 rounded-2xl bg-zinc-100 border border-zinc-300 text-xs sm:text-sm text-zinc-800 flex flex-col items-center gap-2 text-center my-4 shadow-subtle">
              <div className="flex items-center gap-2 font-bold text-zinc-900">
                <AlertCircle className="w-4.5 h-4.5 text-zinc-800" />
                <span>Unable to load activity</span>
              </div>
              <p className="text-zinc-600">{error}</p>
              <button
                type="button"
                onClick={() => loadActivityData()}
                className="mt-2 px-4 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-xl font-bold text-xs sm:text-sm transition-colors shadow-subtle"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:gap-6">
              {/* Segmented Control with Live Counts */}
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
                  <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3.5 rounded-2xl bg-white border border-zinc-200 mt-2 shadow-subtle">
                    <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 shadow-subtle">
                      <PackageSearch className="w-6 h-6" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-base font-bold text-zinc-900">
                        No reports submitted yet
                      </span>
                      <p className="text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed">
                        Lost or found an item on campus? Report it to begin tracking and recovery.
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 pt-2 w-full max-w-xs flex-wrap sm:flex-nowrap">
                      <Link href="/report/lost" className="flex-1 w-full">
                        <Button variant="secondary" size="sm" fullWidth>
                          Report Lost
                        </Button>
                      </Link>
                      <Link href="/report/found" className="flex-1 w-full">
                        <Button variant="primary" size="sm" fullWidth>
                          Report Found
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {reports.map((item) => (
                      <ItemCard
                        key={item.id}
                        id={item.id}
                        name={`${item.type === "found" ? "Found" : "Lost"} · ${item.name}`}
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
                  <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3.5 rounded-2xl bg-white border border-zinc-200 mt-2 shadow-subtle">
                    <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 shadow-subtle">
                      <PackageSearch className="w-6 h-6" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-base font-bold text-zinc-900">
                        No ownership claims yet
                      </span>
                      <p className="text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed">
                        When you submit ownership claims on found items, track verification updates here.
                      </p>
                    </div>
                    <div className="pt-2 w-full max-w-xs">
                      <Link href="/browse" className="w-full">
                        <Button
                          variant="primary"
                          size="sm"
                          fullWidth
                          leftIcon={<Search className="w-4 h-4" />}
                        >
                          Browse Registry
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                <div className="max-w-2xl mx-auto w-full flex flex-col gap-3">
                  {notifications.length > 0 && unreadNotificationsCount > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        id="mark-all-read-btn"
                        onClick={markAllNotificationsRead}
                        className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-zinc-800 hover:text-black px-3 py-1.5 rounded-xl hover:bg-zinc-100 transition-all active:scale-95 shadow-subtle"
                      >
                        <CheckCheck className="w-4 h-4 text-zinc-900" />
                        Mark all as read
                      </button>
                    </div>
                  )}

                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3 rounded-2xl bg-white border border-zinc-200 mt-2 shadow-subtle">
                      <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-500 shadow-subtle">
                        <Bell className="w-6 h-6" />
                      </div>
                      <span className="text-base font-bold text-zinc-900">
                        No alerts
                      </span>
                      <p className="text-xs sm:text-sm text-zinc-600 max-w-xs leading-relaxed">
                        You will receive notifications when your reports are updated or claim reviews conclude.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex flex-col p-4 rounded-2xl border transition-all ${
                            n.isRead
                              ? "bg-white border-zinc-200 shadow-subtle"
                              : "bg-white border-zinc-400 shadow-subtle ring-1 ring-zinc-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ${
                                  n.isRead ? "bg-transparent" : "bg-zinc-900"
                                }`}
                              />
                              <div className="flex flex-col min-w-0">
                                <span
                                  className={`text-sm sm:text-base truncate ${
                                    n.isRead ? "text-zinc-700 font-medium" : "text-zinc-900 font-bold"
                                  }`}
                                >
                                  {n.title}
                                </span>
                                <p className="text-xs sm:text-sm text-zinc-600 mt-1 leading-relaxed">
                                  {n.message}
                                </p>
                              </div>
                            </div>

                            <span className="text-xs text-zinc-400 whitespace-nowrap flex-shrink-0 font-medium">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-2.5 mt-3 pt-2.5 border-t border-zinc-100">
                            {n.link && (
                              <Link
                                href={n.link}
                                className="flex items-center gap-1 text-xs sm:text-sm font-bold text-zinc-800 hover:text-black px-3 py-1.5 rounded-xl hover:bg-zinc-100 active:scale-95 transition-all"
                              >
                                View Details
                                <ExternalLink className="w-3.5 h-3.5 ml-0.5" />
                              </Link>
                            )}

                            {!n.isRead && (
                              <button
                                type="button"
                                id={`mark-read-btn-${n.id}`}
                                onClick={() => markNotificationRead(n.id)}
                                disabled={isUpdatingNotification === n.id}
                                className="text-xs sm:text-sm font-bold text-zinc-900 hover:text-black px-3 py-1.5 rounded-xl hover:bg-zinc-100 active:scale-95 transition-all"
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
            </div>
          )}
        </PullToRefresh>
      </main>

      <BottomNav />
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-50/50">
          <ActivityItemSkeleton />
        </div>
      }
    >
      <ActivityContent />
    </Suspense>
  );
}
