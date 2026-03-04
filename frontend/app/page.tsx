import Link from "next/link";
import Image from "next/image";

export const revalidate = 300;

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-10 sm:px-6 sm:py-14">
      <div className="pointer-events-none absolute inset-0 opacity-60">
        <div
          className="absolute -left-24 top-[-120px] h-72 w-72 rounded-full blur-3xl"
          style={{ background: "rgba(63, 185, 80, 0.24)" }}
        />
        <div
          className="absolute -right-20 top-16 h-72 w-72 rounded-full blur-3xl"
          style={{ background: "rgba(56, 189, 248, 0.2)" }}
        />
      </div>

      <main className="relative mx-auto flex w-full max-w-6xl flex-col gap-8">
        <header className="card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <Image src="/favicon.png" alt="RepoCurator" width={32} height={32} priority />
            <div>
            <p className="text-xs uppercase tracking-[0.22em] muted">RepoCurator</p>
            <h1 className="mt-1 text-lg font-semibold">Research Dataset Operations</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn btn-soft">
              Sign in
            </Link>
            <Link href="/signup" className="btn btn-soft">
              Sign up
            </Link>
            <Link href="/dashboard" className="btn btn-primary">
              Open dashboard
            </Link>
          </div>
        </header>

        <section className="card overflow-hidden p-8 sm:p-12">
          <p className="text-xs uppercase tracking-[0.2em] muted">GitHub Scraping + Dataset Curation</p>
          <h2 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl">
            Build clean, training-ready code datasets from public repositories.
          </h2>
          <p className="mt-5 max-w-2xl text-base muted">
            RepoCurator helps research teams search repos, clone efficiently, remove noise, and export structured datasets for LLM experiments.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/login" className="btn btn-primary">
              Start Secure Session
            </Link>
            <Link href="/signup" className="btn btn-soft">
              Create account
            </Link>
            <a href="#features" className="btn btn-soft">
              Explore features
            </a>
          </div>
        </section>

        <section id="features" className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: "Smart Repository Discovery",
              text: "Run targeted GitHub searches, inspect metadata, and queue high-value repositories."
            },
            {
              title: "Structured Data Pipeline",
              text: "Apply file filters, cleanup logic, and standardized formatting before export."
            },
            {
              title: "Operational Visibility",
              text: "Track jobs, monitor run health, and review dataset progress from one control surface."
            }
          ].map((item) => (
            <article key={item.title} className="card card-lift p-5">
              <h3 className="text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm muted">{item.text}</p>
            </article>
          ))}
        </section>

        <section className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] muted">Ready to launch</p>
            <h3 className="mt-2 text-2xl font-semibold">Authenticate and run your first scraping workflow.</h3>
          </div>
          <Link href="/login" className="btn btn-primary w-full justify-center sm:w-auto">
            Continue to login
          </Link>
        </section>
      </main>
    </div>
  );
}
