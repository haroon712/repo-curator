import AuthForm from "@/components/AuthForm";

type LoginPageProps = {
  searchParams: { next?: string | string[] };
};

export const revalidate = 300;

export default function LoginPage({ searchParams }: LoginPageProps) {
  const nextParam = Array.isArray(searchParams.next) ? searchParams.next[0] : searchParams.next;

  return (
    <div className="min-h-screen px-4 py-14 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[1.2fr_0.9fr]">
        <section className="card p-8">
          <p className="text-xs uppercase tracking-[0.22em] muted">RepoCurator</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight">Secure Authentication</h1>
          <p className="mt-4 max-w-xl text-sm muted">
            Sign in to continue to protected routes such as the dashboard. Session checks run in middleware for every
            protected page request.
          </p>
        </section>
        <AuthForm mode="login" nextParam={nextParam} />
      </div>
    </div>
  );
}
