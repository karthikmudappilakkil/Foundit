// Foundit — Campus Lost & Found
// Production Service Worker
// Version: 1.0.2

const CACHE_NAME = "foundit-static-v3";

const isDev =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1";

// Explicit list of safe, public static assets (zero private or authenticated data)
const PRECACHE_ASSETS = [
  "/manifest.webmanifest",
  "/offline.html",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon.svg",
];

// 1. Install event: Precache safe static assets
// NOTE: We deliberately do NOT call self.skipWaiting() here automatically.
// The new service worker enters the "waiting" state so active users filling forms,
// reviewing items, or submitting claims are never interrupted by unexpected page reloads.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_ASSETS).catch((err) => {
          console.warn("[Foundit SW] Pre-caching static assets warning:", err);
        });
      })
  );
});

// 2. Safe activation via client message:
// When the user taps "Update Now", the client sends { type: "SKIP_WAITING" }.
// The waiting worker calls skipWaiting() explicitly.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// 3. Activate event: Clean up old Foundit cache buckets and claim clients
// Specifically filters for caches prefixed with "foundit-" to avoid deleting unrelated storage entries.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name.startsWith("foundit-") && name !== CACHE_NAME)
            .map((name) => {
              console.log("[Foundit SW] Cleaning obsolete Foundit cache:", name);
              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. STRICT SECURITY GUARD: Never intercept or cache non-GET requests (POST, PATCH, DELETE, etc.)
  if (request.method !== "GET") {
    return;
  }

  // 2. STRICT SECURITY GUARD: Never cache any API endpoints or authenticated routes
  // Specifically: /api/*, /admin, OAuth routes, session cookies, private media, /login
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/login") ||
    url.pathname.includes("/auth/")
  ) {
    return; // Pass through to network with zero caching
  }

  // 3. DEVELOPMENT / HMR GUARD: Never cache Webpack HMR, hot-updates, or Next.js dev chunks
  if (
    url.pathname.includes("webpack") ||
    url.pathname.includes("hot-update") ||
    url.pathname.includes(".hot-update.") ||
    (isDev && url.pathname.startsWith("/_next/"))
  ) {
    return; // Direct network pass-through, no caching
  }

  // 4. Static asset caching: Next.js immutable assets & public static assets
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/favicon.svg"
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 5. HTML Navigation requests: Network-first, fall back to offline page if network is completely unavailable
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => {
        return caches.match("/offline.html").then((offlineResponse) => {
          return (
            offlineResponse ||
            new Response("Offline - Please check your internet connection.", {
              status: 503,
              headers: { "Content-Type": "text/plain" },
            })
          );
        });
      })
    );
    return;
  }
});
