"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function PublicToggle({ id, initial }: { id: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !on;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("generations").update({ is_public: next }).eq("id", id);
    setBusy(false);
    if (!error) setOn(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className="text-small font-semibold underline disabled:opacity-40"
    >
      {on ? "Public" : "Private"}
    </button>
  );
}
