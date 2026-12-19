"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const LogOutButton = dynamic(() =>
  import("@/components/LogOutButton").then((mod) => mod.LogOutButton),
);

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session?.user));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, []);

  const links = (
    <>
      <Link href="/generate" className="relative z-10 text-small font-semibold" onClick={() => setOpen(false)}>
        Generate
      </Link>
      <Link href="/pricing" className="relative z-10 text-small font-semibold" onClick={() => setOpen(false)}>
        Pricing
      </Link>
      {signedIn ? (
        <>
          <Link href="/history" className="relative z-10 text-small font-semibold" onClick={() => setOpen(false)}>
            History
          </Link>
          <Link href="/settings" className="relative z-10 text-small font-semibold" onClick={() => setOpen(false)}>
            Settings
          </Link>
          <LogOutButton />
        </>
      ) : (
        <Link href="/login" className="relative z-10 text-small font-semibold" onClick={() => setOpen(false)}>
          Log in
        </Link>
      )}
    </>
  );

  return (
    <>
      <div className="hidden items-center gap-x-space-4 md:flex">{links}</div>
      <button
        type="button"
        className="relative z-10 text-small font-semibold md:hidden"
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Close" : "Menu"}
      </button>
      {open ? (
        <div
          id="site-menu"
          className="flex w-full flex-col gap-space-3 border-t border-border-subtle py-space-4 md:hidden"
        >
          {links}
        </div>
      ) : null}
    </>
  );
}
