import type { Metadata, Viewport } from "next";
import {
  Fraunces,
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
} from "next/font/google";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { HomeModalProvider } from "@/components/home/HomeClientContext";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const instrumentSerif = Instrument_Serif({
  weight: "400",
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  themeColor: "#1D5A6C",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default:
      "AbroadRoute | Authoritative International Education Discovery Portal",
    template: "%s | AbroadRoute",
  },
  description:
    "Compare global study destinations and career disciplines for Indian students. Discover tuition in INR, post-study visas, and verified university rankings.",
  icons: {
    // Symbol-only lockup (§6): the approved mark below 60px
    icon: [
      { url: "/brand/web/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/web/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/brand/web/favicon-32.png",
    apple: "/brand/web/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${instrumentSerif.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#FDFCF7] text-[#103B47]">
        <AuthProvider>
          <HomeModalProvider>{children}</HomeModalProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
