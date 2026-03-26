"use client";

import Link from "next/link";
import HeroCard from "@/components/landing/HeroCard";
import MagneticLink from "@/components/landing/MagneticLink";
import Reveal from "@/components/landing/Reveal";

export default function HeroSection() {
  return (
    <section className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
      <Reveal className="space-y-6">
        <p className="text-xs uppercase tracking-[0.25em] text-cyan-200/80">Intelligent Repository Intelligence</p>
        <h2 className="font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
          Code intelligence{" "}
          <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-400 bg-clip-text text-transparent">
            Reimagined
          </span>
          .
        </h2>
        <p className="max-w-2xl text-base text-slate-300">
          RepoCurator orchestrates secure extraction, signal filtering, and dataset packaging for high-stakes LLM
          research workflows.
        </p>
        <div className="flex flex-wrap gap-3">
          <MagneticLink href="/login" prefetch className="btn btn-primary">
            Start Secure Session
          </MagneticLink>
          <Link href="/signup" prefetch className="btn btn-soft">
            Create account
          </Link>
          <a href="#features" className="btn btn-soft">
            Explore features
          </a>
        </div>
      </Reveal>
      <Reveal>
        <HeroCard className="card p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200/80">Action console</p>
              <h3 className="mt-2 font-display text-2xl font-semibold">Launch a trusted dataset pipeline.</h3>
            </div>
            <div className="hidden rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-cyan-200/80 sm:block">
              SOC2 + SSO Ready
            </div>
          </div>
          <ul className="mt-6 space-y-3 text-sm text-slate-200">
            {[
              "Verified repo ingestion with secure secrets vault",
              "Deterministic cleaning rulesets and safety checks",
              "Audit-ready exports with signed provenance"
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <MagneticLink
            href="/signup"
            prefetch
            className="btn btn-primary mt-6 w-full justify-center shadow-[0_0_30px_rgba(59,130,246,0.45)]"
          >
            Get Started
          </MagneticLink>
        </HeroCard>
      </Reveal>
    </section>
  );
}
