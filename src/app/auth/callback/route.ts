import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next") ?? "/home";
  const requestOrigin = new URL(request.url).origin;
  const relativeSameOriginPath =
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes("\\");
  const target = relativeSameOriginPath ? new URL(next, request.url) : null;
  const safeNext = target?.origin === requestOrigin
    ? `${target.pathname}${target.search}${target.hash}`
    : "/home";
  if (!code) return NextResponse.redirect(new URL("/login", request.url));
  const response = NextResponse.redirect(new URL(safeNext, request.url));
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "public-anon-placeholder",
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => cookiesToSet.forEach(({name,value,options}) => response.cookies.set(name,value,options)),
      },
    },
  );
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", "auth");
    return NextResponse.redirect(loginUrl);
  }
  return response;
}
