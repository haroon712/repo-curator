"use client";

import MagneticLink from "@/components/landing/MagneticLink";
import Reveal from "@/components/landing/Reveal";

export default function CTASection() {
  return (
    <Reveal>
      <section className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-cyan-200/80">Ready to launch</p>
          <h3 className="mt-2 font-display text-2xl font-semibold">Authenticate and run your first workflow.</h3>
        </div>
        <MagneticLink href="/login" prefetch className="btn btn-primary w-full justify-center sm:w-auto">
          Continue to login
        </MagneticLink>
      </section>
    </Reveal>
  );
}
