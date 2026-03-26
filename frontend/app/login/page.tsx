import AuthForm from "@/components/AuthForm";
import Reveal from "@/components/landing/Reveal";

type LoginPageProps = {
  searchParams: { next?: string | string[] };
};

export const revalidate = 300;

export default function LoginPage({ searchParams }: LoginPageProps) {
  const nextParam = Array.isArray(searchParams.next) ? searchParams.next[0] : searchParams.next;

  return (
    <div className="relative min-h-screen px-4 py-14 sm:px-6">
      <div className="pointer-events-none absolute inset-0">
        <div className="glow-blob left-[-140px] top-[-120px] h-[420px] w-[420px] bg-cyan-400/25" />
        <div className="glow-blob right-[-160px] top-[120px] h-[460px] w-[460px] bg-indigo-400/25" />
      </div>
      <div className="relative mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <Reveal>
          <section className="card h-full p-8">
            <p className="text-xs uppercase tracking-[0.22em] text-cyan-200/80">RepoCurator</p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight">Secure Data Extraction</h1>
            <p className="mt-4 max-w-xl text-sm text-slate-300">
              Authenticate to access a protected, encrypted workspace designed for compliance-ready dataset operations.
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-200">
              {[
                "Single-session vault tokens and hardware-backed secrets",
                "Region-isolated processing with continuous audit trails",
                "Role-based approvals before export"
              ].map((item) => (
                <div key={item} className="flex items-start gap-3">
                  <span className="mt-1 h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.7)]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </section>
        </Reveal>
        <Reveal delayMs={120}>
          <AuthForm mode="login" nextParam={nextParam} />
        </Reveal>
      </div>
    </div>
  );
}
