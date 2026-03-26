"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import MagneticButton from "@/components/MagneticButton";

type AuthMode = "login" | "signup";

type AuthFormResponse = {
  success?: boolean;
  error?: string;
  requires_confirmation?: boolean;
  message?: string;
};

type AuthFormProps = {
  mode: AuthMode;
  nextParam?: string;
};

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function AuthForm({ mode, nextParam }: AuthFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const safeRedirect = useMemo(() => {
    if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
      return "/dashboard";
    }

    if (nextParam === "/login" || nextParam === "/signup") {
      return "/dashboard";
    }

    return nextParam;
  }, [nextParam]);

  const title = mode === "signup" ? "Create account" : "Welcome back";
  const subtitle =
    mode === "signup"
      ? "Sign up with Supabase Auth. Passwords must be at least 8 characters."
      : "Sign in with your Supabase Auth account.";

  const switchHref = mode === "signup" ? "/login" : "/signup";
  const switchCopy =
    mode === "signup" ? "Already registered? Log in" : "Need an account? Sign up";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password
        })
      });

      const payload = (await response.json().catch(() => null)) as AuthFormResponse | null;
      if (!response.ok || !payload?.success) {
        setError(payload?.error ?? "Authentication failed.");
        return;
      }

      if (mode === "signup" && payload.requires_confirmation) {
        setMessage(payload.message ?? "Check your inbox to confirm your account.");
        return;
      }

      window.location.assign(safeRedirect);
    } catch {
      setError("Unable to reach the authentication service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card mx-auto w-full max-w-md p-6 sm:p-7">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm muted">{subtitle}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <label className="block">
          <span className="text-xs uppercase tracking-wide muted">Email</span>
          <input
            required
            type="email"
            className="input-shell mt-1 w-full text-sm focus:ring-2 focus:ring-blue-500/50"
            value={email}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label className="block">
          <span className="text-xs uppercase tracking-wide muted">Password</span>
          <div className="relative mt-1">
            <input
              required
              minLength={8}
              type={showPassword ? "text" : "password"}
              className="input-shell w-full pr-24 text-sm focus:ring-2 focus:ring-blue-500/50"
              value={password}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border px-2 py-1 text-xs"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        {message ? <p className="text-sm text-emerald-300">{message}</p> : null}

        <MagneticButton type="submit" className="btn btn-primary w-full justify-center" disabled={submitting}>
          {submitting
            ? mode === "signup"
              ? "Creating account..."
              : "Signing in..."
            : mode === "signup"
              ? "Create account"
              : "Sign in"}
        </MagneticButton>
      </form>

      <div className="mt-5 text-sm">
        <Link className="underline underline-offset-4" href={switchHref}>
          {switchCopy}
        </Link>
      </div>
    </section>
  );
}
