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

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? "Login failed.");
        return;
      }

      router.replace(safeRedirect);
      router.refresh();
    } catch {
      setError("Could not reach login endpoint.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card p-6">
      <h2 className="text-xl font-semibold">Sign in</h2>
      <p className="mt-1 text-sm muted">Use your configured admin credentials.</p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <label className="block">
          <span className="text-xs uppercase tracking-wide muted">Username</span>
          <input
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="input-shell mt-1 w-full text-sm"
            autoComplete="username"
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
            autoComplete="current-password"
          />
        </label>

        {error ? <p className="text-sm text-rose-300">{error}</p> : null}

        <button type="submit" className="btn btn-primary w-full justify-center" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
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
