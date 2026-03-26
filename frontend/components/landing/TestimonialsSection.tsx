"use client";

import Reveal from "@/components/landing/Reveal";

const testimonials = [
  {
    name: "Maya K.",
    role: "Research Engineering Lead",
    quote: "RepoCurator cut our dataset assembly time by half without sacrificing provenance."
  },
  {
    name: "Luis P.",
    role: "Applied ML Director",
    quote: "The signal filters and review gates feel purpose-built for serious model training."
  },
  {
    name: "Aria D.",
    role: "Data Platform Architect",
    quote: "We finally have a secure, observable pipeline for code intelligence ingestion."
  }
];

export default function TestimonialsSection() {
  return (
    <section className="mt-14">
      <Reveal>
        <div className="flex flex-col gap-3">
          <p className="section-kicker">Operational trust</p>
          <h2 className="font-display text-3xl font-semibold sm:text-4xl">Teams shipping safer datasets</h2>
        </div>
      </Reveal>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {testimonials.map((testimonial, index) => (
          <Reveal key={testimonial.name} delayMs={index * 90}>
            <article className="card h-full p-5">
              <p className="text-sm text-slate-200">"{testimonial.quote}"</p>
              <div className="mt-4 text-xs uppercase tracking-[0.2em] text-cyan-200/80">{testimonial.name}</div>
              <div className="text-xs text-slate-400">{testimonial.role}</div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
