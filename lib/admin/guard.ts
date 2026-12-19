import { createClient } from "@/lib/supabase/server";

export type AdminGate =
  | { ok: true; userId: string; email: string }
  | { ok: false; kind: "unauthenticated" | "forbidden" };

function adminEmail(): string | null {
  const value = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return value || null;
}

function adminUserId(): string | null {
  const value = process.env.ADMIN_USER_ID?.trim();
  return value || null;
}

export async function requireAdmin(): Promise<AdminGate> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const email = user?.email?.trim().toLowerCase();
  if (!user || !email) return { ok: false, kind: "unauthenticated" };

  const allowedEmail = adminEmail();
  const allowedId = adminUserId();
  const emailOk = Boolean(allowedEmail && email === allowedEmail);
  const idOk = Boolean(allowedId && user.id === allowedId);
  if (!emailOk && !idOk) return { ok: false, kind: "forbidden" };

  return { ok: true, userId: user.id, email };
}
