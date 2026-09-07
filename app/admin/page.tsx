import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { requireAdmin } from "@/lib/admin/guard";
import { getAdminStats } from "@/lib/admin/stats";

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <Card className="min-w-0">
      <p className="font-mono text-mono-label uppercase tracking-[0.12em] text-ink/70">{label}</p>
      <p className="mt-space-3 font-heading text-h1 font-bold text-ink">{value}</p>
      <p className="mt-space-2 text-small text-ink/70">{hint}</p>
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
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-space-8 px-space-6 py-space-8">
      <div>
        <h1 className="font-heading text-h1 font-bold">Sales overview</h1>
        <p className="mt-space-2 max-w-measure text-small text-ink/70">
          Counts from the live database. No estimated growth, no fake percentages.
        </p>
      </div>
      {!stats ? (
        <p className="max-w-measure text-body">Counts unavailable.</p>
      ) : (
        <>
          <section className="grid gap-space-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Users" value={stats.users} hint="All accounts" />
            <Kpi label="Active subs" value={stats.activeSubs} hint="Polar status active" />
            <Kpi label="Gens 24h" value={stats.generations24h} hint="Last 24 hours" />
            <Kpi label="Demos 24h" value={stats.anonDemos24h} hint="Unsigned demos" />
          </section>

          <div className="grid gap-space-5 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <h2 className="font-heading text-h3 font-semibold">Plans</h2>
              <p className="mt-space-1 text-small text-ink/70">How accounts are split.</p>
              <ul className="mt-space-5 flex flex-col gap-space-4">
                {(
                  [
                    ["Free", stats.free],
                    ["Starter", stats.starter],
                    ["Pro", stats.pro],
                  ] as const
                ).map(([name, count]) => (
                  <li key={name} className="flex items-baseline justify-between gap-space-4">
                    <span className="font-mono text-mono-label uppercase tracking-[0.12em]">{name}</span>
                    <span className="font-heading text-h2 font-semibold">{count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-space-5 text-small text-ink/70">Gens last 7 days: {stats.generations7d}</p>
            </Card>

            <Card className="lg:col-span-3 overflow-x-auto">
              <h2 className="font-heading text-h3 font-semibold">Recent subscribers</h2>
              <p className="mt-space-1 text-small text-ink/70">Latest active Polar periods.</p>
              {stats.recentSubs.length === 0 ? (
                <p className="mt-space-5 text-body">No active subscribers yet.</p>
              ) : (
                <table className="mt-space-5 w-full text-left text-small">
                  <thead>
                    <tr className="border-b border-border-subtle font-mono text-mono-label uppercase tracking-[0.12em] text-ink/70">
                      <th className="py-space-2 pr-space-3 font-normal">Email</th>
                      <th className="py-space-2 pr-space-3 font-normal">Plan</th>
                      <th className="py-space-2 font-normal">Period start</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentSubs.map((row) => (
                      <tr key={`${row.email}-${row.at}`} className="border-b border-border-subtle last:border-0">
                        <td className="py-space-3 pr-space-3">{row.email}</td>
                        <td className="py-space-3 pr-space-3 font-mono uppercase tracking-[0.08em]">{row.plan}</td>
                        <td className="py-space-3">
                          {row.at ? new Date(row.at).toLocaleString("en-US") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}
    </main>
  );
}
