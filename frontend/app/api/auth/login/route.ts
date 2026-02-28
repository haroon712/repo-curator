import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

type LoginBody = {
  email?: string;
  password?: string;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as LoginBody | null;
  if (!body?.email || !body?.password) {
    return NextResponse.json({ error: "Missing email or password." }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: body.email,
    password: body.password
  });

  if (error || !data.user) {
    return NextResponse.json({ error: error?.message ?? "Invalid credentials." }, { status: 401 });
  }

  return NextResponse.json({ success: true });
}
