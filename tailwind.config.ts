import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        foundit: {
          blue: {
            DEFAULT: "#2563EB",
            50: "#EFF6FF",
            100: "#DBEAFE",
            500: "#3B82F6",
            600: "#2563EB",
            700: "#1D4ED8",
          },
          navy: {
            DEFAULT: "#0F172A",
            dark: "#020617",
            light: "#1E293B",
          },
          slate: {
            body: "#475569",
            muted: "#64748B",
            light: "#94A3B8",
            border: "#E2E8F0",
            bg: "#F8FAFC",
            box: "#F1F5F9",
          },
        },
        status: {
          found: {
            bg: "#DCFCE7",
            text: "#15803D",
          },
          resolved: {
            bg: "#DCFCE7",
            text: "#15803D",
          },
          pending: {
            bg: "#FEF3C7",
            text: "#B45309",
          },
          lost: {
            bg: "#FEE2E2",
            text: "#B91C1C",
          },
          active: {
            bg: "#EFF6FF",
            text: "#1D4ED8",
          },
          rejected: {
            bg: "#F1F5F9",
            text: "#64748B",
          },
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
      maxWidth: {
        mobile: "430px",
      },
      boxShadow: {
        subtle: "0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.03)",
        card: "0 2px 8px -2px rgba(15, 23, 42, 0.06)",
        float: "0 8px 24px -4px rgba(37, 99, 235, 0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
