import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type SignUpBody = {
  email?: string;
  password?: string;
};

const DUPLICATE_EMAIL_MESSAGE = "This email is already registered. Please log in instead.";

function isDuplicateSignupAttempt(errorMessage?: string, identities?: Array<unknown>) {
  const normalized = (errorMessage ?? "").toLowerCase();
  if (
    normalized.includes("already registered") ||
    normalized.includes("already exists") ||
    normalized.includes("duplicate")
  ) {
    return true;
  }

  // Supabase may return an obfuscated user with no identities for an existing email.
  return Array.isArray(identities) && identities.length === 0;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as SignUpBody | null;
  const email = body?.email?.trim().toLowerCase();
  const password = body?.password ?? "";

  if (!email || !password) {
    return NextResponse.json({ error: "Missing email or password." }, { status: 400 });
  }

  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password
  });

  if (isDuplicateSignupAttempt(error?.message, data.user?.identities)) {
    return NextResponse.json({ error: DUPLICATE_EMAIL_MESSAGE }, { status: 409 });
  }

  if (error || !data.user) {
    return NextResponse.json({ error: error?.message ?? "Unable to create account." }, { status: 400 });
  }

  if (!data.session) {
    return NextResponse.json({
      success: true,
      requires_confirmation: true,
      message: "Please check your email to confirm your account."
    });
  }

  return NextResponse.json({ success: true, requires_confirmation: false });
}
