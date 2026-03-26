import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

const protectedPrefixes = ["/dashboard", "/scrape", "/jobs", "/datasets", "/settings", "/search"];
const authRoutes = new Set(["/login", "/signup"]);

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { pathname, search } = request.nextUrl;

  const isProtectedRoute = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthRoute = authRoutes.has(pathname);

  // Performance Optimization: Bypass Supabase checks for public routes (like the landing page)
  if (!isProtectedRoute && !isAuthRoute) {
    return supabaseResponse;
  }

  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

  let finalResponse = supabaseResponse;

  if (isProtectedRoute && !user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    finalResponse = NextResponse.redirect(loginUrl);
  } else if (user && isAuthRoute) {
    finalResponse = NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (finalResponse !== supabaseResponse) {
    supabaseResponse.cookies.getAll().forEach(({ name, value, ...options }) => {
      finalResponse.cookies.set({ name, value, ...options });
    });
  }

  return finalResponse;
}
