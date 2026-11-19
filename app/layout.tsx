import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { PwaUpdateToast } from "@/components/pwa/PwaUpdateToast";
import { PwaProvider } from "@/components/pwa/PwaContext";

export const viewport: Viewport = {
  themeColor: "#1A1A1A",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Foundit — Campus Lost & Found Registry",
  description: "Institutional campus property recovery registry. Report, search, and reclaim lost and found items on campus.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Foundit",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50/50 text-zinc-900 antialiased flex flex-col selection:bg-zinc-900 selection:text-white">
        <PwaProvider>
          <div className="app-frame relative w-full min-h-screen flex flex-col flex-1">
            {children}
          </div>
          <PwaInstallPrompt />
          <PwaUpdateToast />
        </PwaProvider>
      </body>
    </html>
  );
}
