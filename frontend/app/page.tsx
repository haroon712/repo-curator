import CTASection from "@/components/landing/CTASection";
import HeroSection from "@/components/landing/HeroSection";
import LandingHeader from "@/components/landing/LandingHeader";
import LazyLandingSections from "@/components/landing/LazyLandingSections";

export const revalidate = 300;

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-10 sm:px-6 sm:py-14">
      <div className="pointer-events-none absolute inset-0">
        <div className="glow-blob left-[-120px] top-[-160px] h-[460px] w-[460px] bg-cyan-400/30" />
        <div className="glow-blob right-[-160px] top-[-60px] h-[520px] w-[520px] bg-indigo-400/30" />
        <div className="glow-blob bottom-[-220px] left-[30%] h-[520px] w-[520px] bg-blue-500/20" />
      </div>

      <main className="relative mx-auto flex w-full max-w-6xl flex-col gap-12">
        <LandingHeader />
        <HeroSection />
        <LazyLandingSections />
        <CTASection />
      </main>
    </div>
  );
}
