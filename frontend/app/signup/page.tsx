import AuthForm from "@/components/AuthForm";

type SignupPageProps = {
  searchParams: { next?: string | string[] };
};

export const revalidate = 300;

export default function SignupPage({ searchParams }: SignupPageProps) {
  const nextParam = Array.isArray(searchParams.next) ? searchParams.next[0] : searchParams.next;

  return (
    <div className="min-h-screen px-4 py-14 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[1.2fr_0.9fr]">
        <section className="card p-8">
          <p className="text-xs uppercase tracking-[0.22em] muted">RepoCurator</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight">Create A Secure Account</h1>
          <p className="mt-4 max-w-xl text-sm muted">
            Register with Supabase Auth using email and password. Duplicate emails are blocked with a clear error and
            protected pages remain inaccessible until authenticated.
          </p>
        </section>
        <AuthForm mode="signup" nextParam={nextParam} />
      </div>
    </div>
  );
}
