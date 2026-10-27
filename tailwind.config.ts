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
        institutional: {
          primary: "#1A1A1A",
          secondary: "#71717A",
          tertiary: "#A1A1AA",
          surface: "#F9F9FB",
          border: "#E4E4E7",
        },
        foundit: {
          blue: {
            DEFAULT: "#1A1A1A",
            50: "#F4F4F5",
            100: "#E4E4E7",
            500: "#71717A",
            600: "#1A1A1A",
            700: "#09090B",
          },
          navy: {
            DEFAULT: "#1A1A1A",
            dark: "#09090B",
            light: "#27272A",
          },
          slate: {
            body: "#52525B",
            muted: "#71717A",
            light: "#A1A1AA",
            border: "#E4E4E7",
            bg: "#F9F9FB",
            box: "#F4F4F5",
          },
        },
        status: {
          found: {
            bg: "#F4F4F5",
            text: "#18181B",
          },
          resolved: {
            bg: "#F4F4F5",
            text: "#18181B",
          },
          pending: {
            bg: "#FEF3C7",
            text: "#92400E",
          },
          lost: {
            bg: "#FEE2E2",
            text: "#991B1B",
          },
          active: {
            bg: "#F4F4F5",
            text: "#18181B",
          },
          rejected: {
            bg: "#F4F4F5",
            text: "#71717A",
          },
        },
      },
      fontFamily: {
        sans: [
          "Hanken Grotesk",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      maxWidth: {
        mobile: "460px",
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(0, 0, 0, 0.03)",
        card: "0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.02)",
        float: "0 4px 16px -2px rgba(0, 0, 0, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
