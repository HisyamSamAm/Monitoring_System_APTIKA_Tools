import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./features/**/*.{ts,tsx}",
    "./shared/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--bg-canvas) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--bg-surface) / <alpha-value>)",
          muted: "rgb(var(--bg-surface-muted) / <alpha-value>)",
          subtle: "rgb(var(--bg-surface-subtle) / <alpha-value>)",
        },
        subtle: "rgb(var(--border-subtle) / <alpha-value>)",
        hairline: "rgb(var(--border-hairline) / <alpha-value>)",
        border: "rgb(var(--border-subtle) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--text-primary) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary) / <alpha-value>)",
          muted: "rgb(var(--text-muted) / <alpha-value>)",
        },
        focal: "rgb(var(--focal-bg) / <alpha-value>)",
        sidebar: {
          DEFAULT: "rgb(var(--bg-surface) / <alpha-value>)",
          foreground: "rgb(var(--text-primary) / <alpha-value>)",
          muted: "rgb(var(--text-muted) / <alpha-value>)",
          active: "rgb(var(--bg-surface-muted) / <alpha-value>)",
        },
        brand: {
          DEFAULT: "rgb(var(--brand-primary) / <alpha-value>)",
          text: "rgb(var(--brand-text) / <alpha-value>)",
          foreground: "#FFFFFF",
          soft: "rgb(var(--brand-soft) / <alpha-value>)",
        },
        status: {
          online: "rgb(var(--status-online) / <alpha-value>)",
          onlineText: "rgb(var(--status-online-text) / <alpha-value>)",
          warning: "rgb(var(--status-warning) / <alpha-value>)",
          warningText: "rgb(var(--status-warning-text) / <alpha-value>)",
          offline: "rgb(var(--status-offline) / <alpha-value>)",
          offlineText: "rgb(var(--status-offline-text) / <alpha-value>)",
          maintenance: "rgb(var(--status-maintenance) / <alpha-value>)",
        },
      },
      textColor: {
        brand: {
          DEFAULT: "rgb(var(--brand-text) / <alpha-value>)",
          text: "rgb(var(--brand-text) / <alpha-value>)",
          foreground: "#FFFFFF",
          soft: "rgb(var(--brand-soft) / <alpha-value>)",
        },
        status: {
          online: "rgb(var(--status-online-text) / <alpha-value>)",
          onlineText: "rgb(var(--status-online-text) / <alpha-value>)",
          warning: "rgb(var(--status-warning-text) / <alpha-value>)",
          warningText: "rgb(var(--status-warning-text) / <alpha-value>)",
          offline: "rgb(var(--status-offline-text) / <alpha-value>)",
          offlineText: "rgb(var(--status-offline-text) / <alpha-value>)",
          maintenance: "rgb(var(--status-maintenance) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", '"Inter"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: [
          "var(--font-mono)",
          '"JetBrains Mono"',
          '"SFMono-Regular"',
          "ui-monospace",
          "monospace",
        ],
      },
      borderRadius: {
        xl: "0.875rem",
        card: "1.5rem",
      },
      boxShadow: {
        soft: "0 4px 18px rgba(15, 23, 42, 0.05)",
        "soft-lg": "0 10px 28px rgba(15, 23, 42, 0.10)",
        "soft-dark": "0 6px 20px rgba(0, 0, 0, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
