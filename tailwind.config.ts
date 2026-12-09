import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        emerald: {
          950: "#0C2923",
          900: "#10372E",
          800: "#17483B",
          700: "#1D5A4A",
        },
        champagne: { DEFAULT: "#D7BB7A", light: "#E9D8B2", dark: "#A9894D" },
        ivory: "#F7F5EF",
        mist: "#E8EAE7",
        ink: "#14201C",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui"],
        urdu: ["Noto Nastaliq Urdu", "Noto Naskh Arabic", "serif"],
      },
      boxShadow: {
        glass: "0 16px 50px rgba(12,41,35,.09), inset 0 1px 0 rgba(255,255,255,.65)",
        soft: "0 12px 36px rgba(12,41,35,.08)",
        glow: "0 0 0 1px rgba(215,187,122,.2), 0 16px 40px rgba(215,187,122,.13)",
      },
      borderRadius: { "4xl": "2rem" },
      animation: { "fade-up": "fadeUp .65s cubic-bezier(.2,.8,.2,1) both", "pulse-soft": "pulseSoft 2.4s ease-in-out infinite" },
      keyframes: {
        fadeUp: { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        pulseSoft: { "0%,100%": { opacity: ".65" }, "50%": { opacity: "1" } },
      },
    },
  },
  plugins: [],
} satisfies Config;
