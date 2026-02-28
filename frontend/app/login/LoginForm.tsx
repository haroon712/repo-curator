"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type LoginFormProps = {
  nextParam?: string;
};

export default function LoginForm({ nextParam }: LoginFormProps) {
  const router = useRouter();
  const safeRedirect = useMemo(() => {
    if (!nextParam || !nextParam.startsWith("/")) {
      return "/dashboard";
    }
    if (nextParam === "/login") {
      return "/dashboard";
    }
    return nextParam;
  }, [nextParam]);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        requires_confirmation?: boolean;
        message?: string;
      } | null;

      if (!response.ok || !data?.success) {
        setError(data?.error ?? "Authentication failed.");
        setSubmitting(false);
        return;
      }

      if (data.requires_confirmation) {
        setError(data.message ?? "Please check your email to confirm your account.");
        setSubmitting(false);
        return;
      }

      // Hard redirect ensures cookies are definitively re-read by middleware
      window.location.assign(safeRedirect);
    } catch {
      setError("Could not reach login endpoint.");
      setSubmitting(false);
    }
  }

  return (
    <section className="card p-6">
      <h2 className="text-xl font-semibold">{mode === "signin" ? "Sign in" : "Create account"}</h2>
      <p className="mt-1 text-sm muted">Use Supabase email/password authentication.</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`btn ${mode === "signin" ? "btn-primary" : "btn-soft"} justify-center`}
          onClick={() => {
            setMode("signin");
            setError(null);
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`btn ${mode === "signup" ? "btn-primary" : "btn-soft"} justify-center`}
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
        >
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <label className="block">
          <span className="text-xs uppercase tracking-wide muted">Email</span>
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="input-shell mt-1 w-full text-sm"
            autoComplete="email"
          />
        </label>

        <label className="block">
          <span className="text-xs uppercase tracking-wide muted">Password</span>
          <input
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="input-shell mt-1 w-full text-sm"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </label>

        {error ? <p className="text-sm text-rose-300">{error}</p> : null}

        <button type="submit" className="btn btn-primary w-full justify-center" disabled={submitting}>
          {submitting
            ? mode === "signup"
              ? "Creating account..."
              : "Signing in..."
            : mode === "signup"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="mt-4 text-xs muted">
        Need context first?{" "}
        <Link href="/" className="underline underline-offset-2">
          View the landing page
        </Link>
        .
      </p>
    </section>
  );
}
