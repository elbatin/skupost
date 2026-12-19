import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function getUserOrNull(timeoutMs = 4000): Promise<User | null> {
  try {
    const supabase = await createClient();
    const result = await Promise.race([
      supabase.auth.getUser(),
      new Promise<{ data: { user: null } }>((resolve) => {
        setTimeout(() => resolve({ data: { user: null } }), timeoutMs);
      }),
    ]);
    return result.data.user ?? null;
  } catch {
    return null;
  }
}
