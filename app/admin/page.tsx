import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { requireAdmin } from "@/lib/admin/guard";
import { getAdminStats } from "@/lib/admin/stats";

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <p className="font-mono text-mono-label font-normal uppercase tracking-[0.12em] text-ink">
        {label}
      </p>
      <p className="mt-space-3 font-heading text-h1 font-bold text-ink">{value}</p>
    </Card>
  );
}

export default async function AdminPage() {
  const gate = await requireAdmin();
  if (!gate.ok && gate.kind === "unauthenticated") {
    redirect("/login?next=/admin");
  }
  if (!gate.ok) notFound();

  const stats = await getAdminStats();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">Admin</h1>
      {!stats ? (
        <p className="max-w-measure text-body">Counts unavailable.</p>
      ) : (
        <>
          <section className="flex flex-col gap-space-4">
            <h2 className="font-heading text-h2 font-semibold">Accounts</h2>
            <div className="grid gap-space-4 sm:grid-cols-2">
              <StatCard label="Users" value={stats.users} />
              <StatCard label="Free" value={stats.free} />
              <StatCard label="Starter" value={stats.starter} />
              <StatCard label="Pro" value={stats.pro} />
            </div>
          </section>
          <section className="flex flex-col gap-space-4">
            <h2 className="font-heading text-h2 font-semibold">Usage</h2>
            <div className="grid gap-space-4 sm:grid-cols-2">
              <StatCard label="Gens 24h" value={stats.generations24h} />
              <StatCard label="Gens 7d" value={stats.generations7d} />
              <StatCard label="Demos 24h" value={stats.anonDemos24h} />
            </div>
          </section>
          <section className="flex flex-col gap-space-4">
            <h2 className="font-heading text-h2 font-semibold">Billing</h2>
            <div className="grid gap-space-4 sm:grid-cols-2">
              <StatCard label="Active subs" value={stats.activeSubs} />
            </div>
          </section>
          <section className="flex flex-col gap-space-4">
            <h2 className="font-heading text-h2 font-semibold">Recent subscribers</h2>
            {stats.recentSubs.length === 0 ? (
              <p className="text-body">No active subscribers yet.</p>
            ) : (
              <ul className="flex flex-col gap-space-3">
                {stats.recentSubs.map((row) => (
                  <li key={`${row.email}-${row.at}`}>
                    <Card>
                      <p className="font-mono text-mono-label uppercase tracking-[0.12em] text-ink">
                        {row.plan}
                      </p>
                      <p className="mt-space-2 text-body">{row.email}</p>
                      <p className="mt-space-1 text-small">
                        {row.at ? new Date(row.at).toLocaleString("en-US") : "—"}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
