/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  // One app-wide light/dark toggle (src/lib/theme.tsx) stamps `data-mode`
  // on <html> — not the OS `prefers-color-scheme` Tailwind's default
  // "media" strategy reads.
  darkMode: ["selector", '[data-mode="dark"]'],
  theme: {
    extend: {
      colors: {
        canvas: "#e8faa0",
        panel: "#dfe3bd",
        card: "#fbfaf1",
        well: "#f1eee4",
        ink: "#1c1c16",
        "ink-soft": "#46483a",
        line: "#c7c8b6",
        olive: "#536219",
        "olive-soft": "#d9eb92",
        ok: "#2d8654",
        "ok-bg": "#eaf5ec",
        bad: "#c4301f",
        "bad-bg": "#fbeae7",
        warn: "#6b5410",
        "warn-bg": "#fde865",
        steel: "#cfe6f0",
      },
      boxShadow: {
        hard: "3px 3px 0 0 #1c1c16",
        "hard-sm": "2px 2px 0 0 #1c1c16",
        "hard-lg": "4px 4px 0 0 #000",
      },
      fontFamily: {
        grotesk: ['"Space Grotesk"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
