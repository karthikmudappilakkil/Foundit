import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Foundit — Campus Lost & Found",
  description: "Report, search and reclaim lost and found items on campus — all in one place.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 flex justify-center py-0 sm:py-6 antialiased">
        <div className="mobile-frame relative pb-20">{children}</div>
      </body>
    </html>
  );
}
