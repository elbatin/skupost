import Link from "next/link";
import { LogOutButton } from "@/components/LogOutButton";
import { getUserOrNull } from "@/lib/supabase/get-user";

export async function SiteHeader() {
  const user = await getUserOrNull();

  return (
    <header className="sticky top-0 z-50 border-b border-border-subtle bg-paper">
      <nav
        className="mx-auto flex w-full min-w-0 max-w-3xl flex-wrap items-center justify-end gap-x-space-4 gap-y-space-2 px-space-6 py-space-5"
        aria-label="Main"
      >
        <Link href="/" className="relative z-10 mr-auto font-heading text-h3 font-bold">
          Skupost
        </Link>
        <Link href="/generate" className="relative z-10 text-small font-semibold">
          Generate
        </Link>
        <Link href="/pricing" className="relative z-10 text-small font-semibold">
          Pricing
        </Link>
        {user ? (
          <>
            <Link href="/history" className="relative z-10 text-small font-semibold">
              History
            </Link>
            <Link href="/settings" className="relative z-10 text-small font-semibold">
              Settings
            </Link>
            <LogOutButton />
          </>
        ) : (
          <Link href="/login" className="relative z-10 text-small font-semibold">
            Log in
          </Link>
        )}
      </nav>
    </header>
  );
}
