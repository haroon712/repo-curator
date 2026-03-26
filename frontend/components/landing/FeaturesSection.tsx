"use client";

import Reveal from "@/components/landing/Reveal";

const features = [
  {
    title: "Precision Repo Discovery",
    text: "Map high-signal repositories with curated filters and verified metadata.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 6h9a3 3 0 0 1 3 3v9H7a3 3 0 0 1-3-3Z" />
        <path d="M16 8h3a1 1 0 0 1 1 1v9h-3a1 1 0 0 1-1-1Z" />
        <path d="M8 10h4" />
      </svg>
    )
  },
  {
    title: "Schema-Aware Cleaning",
    text: "Normalize file structures, prune noise, and enforce dataset integrity.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M5 7h14" />
        <path d="M5 12h10" />
        <path d="M5 17h7" />
        <path d="M17 12l2 2 4-4" />
      </svg>
    )
  },
  {
    title: "Dataset Assembly Ops",
    text: "Coordinate extraction, transforms, and exports with precise controls.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 3v18" />
        <path d="M5 7h14" />
        <path d="M7 14h10" />
        <path d="M9 18h6" />
      </svg>
    )
  },
  {
    title: "Trust-First Storage",
    text: "Encrypted object snapshots with deterministic hashing for provenance.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" />
        <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0Z" />
      </svg>
    )
  },
  {
    title: "Realtime Job Telemetry",
    text: "Observe throughput, latency, and accuracy as pipelines execute.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 19h16" />
        <path d="M6 17V9" />
        <path d="M12 17V5" />
        <path d="M18 17v-7" />
      </svg>
    )
  },
  {
    title: "Human-in-the-Loop Review",
    text: "Review diffs, approve packages, and ship curated datasets faster.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M7 7h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z" />
        <path d="M9 11h6" />
        <path d="M9 15h4" />
      </svg>
    )
  }
];

export default function FeaturesSection() {
  return (
    <section id="features" className="mt-12">
      <Reveal>
        <div className="flex flex-col gap-3">
          <p className="section-kicker">Precision workflows</p>
          <h2 className="font-display text-3xl font-semibold sm:text-4xl">Six core systems powering RepoCurator</h2>
          <p className="max-w-2xl text-sm text-slate-300">
            A focused suite of controls to extract, clean, and package high-value code datasets with confidence.
          </p>
        </div>
      </Reveal>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {features.map((feature, index) => (
          <Reveal key={feature.title} delayMs={index * 90}>
            <article className="card card-lift h-full p-5">
              <div className="flex items-center gap-3 text-cyan-300">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/5">{feature.icon}</div>
                <h3 className="text-base font-semibold text-slate-100">{feature.title}</h3>
              </div>
              <p className="mt-3 text-sm text-slate-300">{feature.text}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
