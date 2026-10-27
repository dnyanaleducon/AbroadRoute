import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--route-canvas)",
        foreground: "var(--route-ink)",
        route: {
          peacock: "var(--route-peacock)",
          peacockDeep: "var(--route-peacock-deep)",
          peacockLight: "var(--route-peacock-light)",
          gold: "var(--route-gold)",
          goldSoft: "var(--route-gold-soft)",
          goldDeep: "var(--route-gold-deep)",
          amethyst: "var(--route-amethyst)",
          amethystSoft: "var(--route-amethyst-soft)",
          sage: "var(--route-sage)",
          sageDeep: "var(--route-sage-deep)",
          copper: "var(--route-copper)",
          copperSoft: "var(--route-copper-soft)",
          canvas: "var(--route-canvas)",
          ivory: "var(--route-ivory)",
          sand: "var(--route-sand)",
          parchment: "var(--route-parchment)",
          ink: "var(--route-ink)",
          inkSoft: "var(--route-ink-soft)",
          muted: "var(--route-muted)",
        },
      },
      fontFamily: {
        display: ["var(--font-fraunces)", "Georgia", "serif"],
        serif: ["var(--font-instrument-serif)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "-apple-system", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "Menlo", "monospace"],
      },
      // Profile completeness highlights (used with motion-safe:)
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "reminder-in": {
          "0%": { opacity: "0", transform: "translateY(12px) scale(0.97)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "60%, 100%": { transform: "translateX(250%)" },
        },
        "soft-pulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(234, 92, 43, 0.45)" },
          "50%": { boxShadow: "0 0 0 6px rgba(234, 92, 43, 0)" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "translateY(4px) scale(0.9)" },
          "15%": { opacity: "1", transform: "translateY(0) scale(1.08)" },
          "25%, 80%": { opacity: "1", transform: "translateY(0) scale(1)" },
          "100%": { opacity: "0", transform: "translateY(-4px) scale(1)" },
        },
      },
      animation: {
        shimmer: "shimmer 3.5s ease-in-out infinite",
        "soft-pulse": "soft-pulse 2.4s ease-in-out infinite",
        "pop-in": "pop-in 3s ease-out forwards",
        "overlay-in": "fade-in 200ms ease-out",
        "reminder-in": "reminder-in 300ms ease-out",
      },
    },
  },
  plugins: [],
};
export default config;
