import { Metadata } from "next";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ROICalculatorClient } from "@/components/tools/ROICalculatorClient";

export const metadata: Metadata = {
  title: "Executive MBA (EMBA) ROI & Career Gain Calculator | AbroadRoute",
  description:
    "Model illustrative Executive MBA scenarios: compare gross salary paths with and without an EMBA, see month-by-month break-even and a 10-year net position, with research sources and methodology shown.",
  alternates: {
    canonical: "/roi-calculator",
  },
};

export default function ROICalculatorPage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FDFCF7]">
      <Header />
      <main className="flex-1">
        <ROICalculatorClient />
      </main>
      <Footer />
    </div>
  );
}
