import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type SignUpBody = {
  email?: string;
  password?: string;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as SignUpBody | null;
  if (!body?.email || !body?.password) {
    return NextResponse.json({ error: "Missing email or password." }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email: body.email,
    password: body.password
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const user = data.user;
  const session = data.session;

  if (!user) {
    return NextResponse.json(
      { error: "Signup completed but no user was returned." },
      { status: 400 }
    );
  }

  // If session is null, it usually means email confirmation is required
  if (!session) {
    return NextResponse.json({
      success: true,
      requires_confirmation: true,
      message: "Please check your email to confirm your account."
    });
  }

  return NextResponse.json({ success: true, requires_confirmation: false });
}
