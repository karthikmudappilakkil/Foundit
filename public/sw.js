// Foundit — Campus Lost & Found
// Production Service Worker
// Version: 1.0.1

const CACHE_NAME = "foundit-static-v2";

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

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_ASSETS).catch((err) => {
          console.warn("[Foundit SW] Pre-caching static assets warning:", err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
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
