import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { getUserOrNull } from "@/lib/supabase/get-user";

export async function SiteHeader() {
  const user = await getUserOrNull();

  return (
    <header className="sticky top-0 z-50 border-b border-border-subtle bg-paper">
      <nav
        className="mx-auto flex w-full min-w-0 max-w-2xl flex-wrap items-center justify-end gap-x-space-4 gap-y-space-2 px-6 py-space-5"
        aria-label="Main"
      >
        <Link href="/" className="relative z-10 mr-auto font-heading text-h3 font-bold">
          Skupost
        </Link>
        <SiteNav signedIn={Boolean(user)} />
      </nav>
    </header>
  );
}
