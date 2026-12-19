import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ACQUISITION_COOKIE,
  ACQUISITION_MAX_AGE,
  serializeTouch,
  touchFromLanding,
} from "@/lib/attribution/touch";
import { supabasePublicConfig } from "@/lib/supabase/env";

function skipFirstTouch(request: NextRequest): boolean {
  if (request.nextUrl.pathname.startsWith("/api/")) return true;
  const purpose = `${request.headers.get("purpose") ?? ""} ${request.headers.get("sec-purpose") ?? ""}`.toLowerCase();
  if (purpose.includes("prefetch")) return true;
  if (request.headers.get("next-router-prefetch") === "1") return true;
  if (request.headers.get("x-middleware-prefetch") === "1") return true;
  return false;
}

function stampFirstTouch(request: NextRequest, response: NextResponse) {
  if (skipFirstTouch(request)) return;
  if (request.cookies.has(ACQUISITION_COOKIE)) return;
  const touch = touchFromLanding(
    request.nextUrl.searchParams,
    request.nextUrl.host,
    request.headers.get("referer"),
  );
  response.cookies.set(ACQUISITION_COOKIE, serializeTouch(touch), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACQUISITION_MAX_AGE,
  });
}

function isDocument(request: NextRequest): boolean {
  const accept = request.headers.get("accept") ?? "";
  return request.method === "GET" && accept.includes("text/html");
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = supabasePublicConfig();
  if (!config || !isDocument(request)) {
    stampFirstTouch(request, response);
    return response;
  }
  const { url, publishableKey } = config;

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  await Promise.race([
    supabase.auth.getUser(),
    new Promise<void>((resolve) => {
      setTimeout(resolve, 4000);
    }),
  ]);
  stampFirstTouch(request, response);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
