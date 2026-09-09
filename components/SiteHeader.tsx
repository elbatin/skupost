import Link from "next/link";
import { LogOutButton } from "@/components/LogOutButton";
import { createClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="sticky top-0 z-50 border-b border-border-subtle bg-paper">
      <nav
        className="mx-auto flex w-full max-w-3xl items-center justify-between gap-space-4 px-space-6 py-space-5"
        aria-label="Main"
      >
        <Link href="/" className="relative z-10 font-heading text-h3 font-bold">
          Skupost
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-space-5">
          {user ? (
            <>
              <Link href="/generate" className="text-small font-semibold">
                Generate
              </Link>
              <Link href="/history" className="text-small font-semibold">
                History
              </Link>
              <Link href="/pricing" className="text-small font-semibold">
                Pricing
              </Link>
              <Link href="/settings" className="text-small font-semibold">
                Settings
              </Link>
              <LogOutButton />
            </>
          ) : (
            <>
              <Link href="/pricing" className="text-small font-semibold">
                Pricing
              </Link>
              <Link href="/login" className="text-small font-semibold">
                Log in
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
