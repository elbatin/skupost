"use client";

import { useState } from "react";

export function LogOutButton() {
  const [busy, setBusy] = useState(false);

  async function onLogOut() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth/signout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        setBusy(false);
        return;
      }
      window.location.assign("/");
    } catch {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={onLogOut}
      disabled={busy}
      className="text-small font-semibold underline disabled:opacity-40"
    >
      {busy ? "Signing out…" : "Log out"}
    </button>
  );
}
