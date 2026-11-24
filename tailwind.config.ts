import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    // Brand Guidelines v5.1 §7: only brand colours exist. Tailwind's default
    // palette (slate, blue, emerald, rose…) is intentionally NOT available.
    // Each scale is anchored on the official hex at the marked step.
    colors: {
      transparent: "transparent",
      current: "currentColor",
      inherit: "inherit",
      white: "#FFFFFF", // cards stay pure white (§15 swap map)
      black: "#000000",
      // Warm neutral, replaces cool slate (§15: #64748B → #6B6B6B)
      ink: {
        50: "#FAF8F1",
        100: "#F2EDE1",
        200: "#E4DCCB",
        300: "#D9CFB8", // Parchment
        400: "#A39C8E",
        500: "#6B6B6B", // Muted
        600: "#555350",
        700: "#3A3A3A", // Ink Soft
        800: "#2A2A2A",
        900: "#1A1A1A", // Ink
        950: "#121212",
      },
      peacock: {
        50: "#EEF5F7",
        100: "#D6E7EC",
        200: "#B0D0D9",
        300: "#7BAAB8", // Peacock Light
        400: "#4F8799",
        500: "#2E6F82",
        600: "#1D5A6C", // Peacock Teal
        700: "#174B5A",
        800: "#103B47", // Peacock Deep
        900: "#0C2E38",
        950: "#081F26",
      },
      gold: {
        50: "#FCF6EC",
        100: "#F8EBD3",
        200: "#F1D7A9",
        300: "#EBC783", // Gold Soft
        400: "#E2AF5F",
        500: "#D89A3E", // Saffron Gold
        600: "#BF8432",
        700: "#A67E2F", // Gold Deep
        800: "#7F5F22",
        900: "#5E4619",
        950: "#3D2D10",
      },
      amethyst: {
        50: "#F4F2F9",
        100: "#E8E4F3",
        200: "#D3CBE7",
        300: "#A798CD", // Amethyst Soft
        400: "#9383C0",
        500: "#7C6BAE", // Amethyst Violet
        600: "#685897",
        700: "#56487D",
        800: "#433862",
        900: "#322A49",
        950: "#211C30",
      },
      copper: {
        50: "#FBF1EE",
        100: "#F6E0D9",
        200: "#ECBFB2",
        300: "#E09E8A",
        400: "#CC7A62",
        500: "#B8593E", // Copper Terracotta
        600: "#9F4A32",
        700: "#843D29",
        800: "#6A3121",
        900: "#50251A",
        950: "#351811",
      },
      // Success / positive states (replaces emerald; §7 avoids saturated green)
      sage: {
        50: "#F1F8F5",
        100: "#E0EFE8",
        200: "#C6E0D4",
        300: "#A8CDBD", // Pearl Sage
        400: "#7FB29C",
        500: "#5C957D",
        600: "#477A65",
        700: "#3A6253",
        800: "#2F4F43",
        900: "#253F36",
        950: "#172822",
      },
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
        copper: "var(--route-copper)",
        canvas: "var(--route-canvas)",
        ivory: "var(--route-ivory)",
        sand: "var(--route-sand)",
        parchment: "var(--route-parchment)",
        ink: "var(--route-ink)",
        inkSoft: "var(--route-ink-soft)",
        muted: "var(--route-muted)",
      },
    },
    extend: {
      // Defaults Tailwind would otherwise pull from the removed gray/blue scales
      borderColor: { DEFAULT: "#E4DCCB" },
      ringColor: { DEFAULT: "#1D5A6C" },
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
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(216, 154, 62, 0.45)" },
          "50%": { boxShadow: "0 0 0 6px rgba(216, 154, 62, 0)" },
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
