import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border-subtle px-space-6 py-space-5">
      <nav className="mx-auto flex w-full max-w-xl justify-center gap-space-5 text-small">
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
        <Link href="/terms" className="underline">
          Terms
        </Link>
      </nav>
    </footer>
  );
}
