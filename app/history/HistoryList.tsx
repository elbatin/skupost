"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { PublicToggle } from "@/app/history/PublicToggle";

export type HistoryRow = {
  id: string;
  created_at: string;
  is_public: boolean;
  title: string;
};

export function HistoryList({ rows }: { rows: HistoryRow[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => row.title.toLowerCase().includes(needle));
  }, [query, rows]);

  return (
    <div className="flex flex-col gap-space-5">
      <p className="text-small">
        Public pages can be opened with the link. Private stays on your account.
      </p>
      <Input
        id="history-search"
        label="Search by product name"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {!filtered.length ? (
        <EmptyState
          title="No matching posts"
          body="Try another product name, or generate posts while signed in."
        />
      ) : (
        <ul className="flex flex-col gap-space-4">
          {filtered.map((row) => {
            const when = new Date(row.created_at).toLocaleString("en-US");
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-baseline justify-between gap-space-3 border border-border-subtle px-space-4 py-space-4"
              >
                <div>
                  <p className="font-heading text-h3 font-semibold">{row.title}</p>
                  <p className="text-small">{when}</p>
                </div>
                <div className="flex items-center gap-space-4">
                  <PublicToggle id={row.id} initial={row.is_public} />
                  <Link href={`/p/${row.id}`} className="text-small font-semibold underline">
                    View
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
