import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { PageShell } from "@/components/PageShell";
import { requireAdmin } from "@/lib/admin/guard";
import { getAcquisition, getAdminStats } from "@/lib/admin/stats";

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

  const [stats, acquisition] = await Promise.all([getAdminStats(), getAcquisition()]);

  return (
    <PageShell>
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

          <Card className="overflow-x-auto">
            <h2 className="font-heading text-h3 font-semibold">Acquisition</h2>
            <p className="mt-space-1 text-small text-ink/70">
              Last 30 days, by first-touch source and campaign. Paying is signups from that window
              on an active paid plan.
            </p>
            {acquisition === null ? (
              <p className="mt-space-5 text-body">Acquisition unavailable.</p>
            ) : acquisition.length === 0 ? (
              <p className="mt-space-5 text-body">No demos or signups in the last 30 days.</p>
            ) : (
              <table className="mt-space-5 w-full text-left text-small">
                <thead>
                  <tr className="border-b border-border-subtle font-mono text-mono-label uppercase tracking-[0.12em] text-ink/70">
                    <th className="py-space-2 pr-space-3 font-normal">Source</th>
                    <th className="py-space-2 pr-space-3 font-normal">Campaign</th>
                    <th className="py-space-2 pr-space-3 font-normal">Views</th>
                    <th className="py-space-2 pr-space-3 font-normal">Sample</th>
                    <th className="py-space-2 pr-space-3 font-normal">Starts</th>
                    <th className="py-space-2 pr-space-3 font-normal">Done</th>
                    <th className="py-space-2 pr-space-3 font-normal">Fail</th>
                    <th className="py-space-2 pr-space-3 font-normal">Left</th>
                    <th className="py-space-2 pr-space-3 font-normal">Signup view</th>
                    <th className="py-space-2 pr-space-3 font-normal">Signed up</th>
                    <th className="py-space-2 pr-space-3 font-normal">Checkout</th>
                    <th className="py-space-2 pr-space-3 font-normal">Demos</th>
                    <th className="py-space-2 pr-space-3 font-normal">Signups</th>
                    <th className="py-space-2 font-normal">Paying</th>
                  </tr>
                </thead>
                <tbody>
                  {acquisition.map((row) => (
                    <tr
                      key={`${row.source}-${row.campaign}`}
                      className="border-b border-border-subtle last:border-0"
                    >
                      <td className="py-space-3 pr-space-3 font-mono">{row.source}</td>
                      <td className="py-space-3 pr-space-3 font-mono">{row.campaign}</td>
                      <td className="py-space-3 pr-space-3">{row.landingViews}</td>
                      <td className="py-space-3 pr-space-3">{row.sampleClicks}</td>
                      <td className="py-space-3 pr-space-3">{row.demoStarts}</td>
                      <td className="py-space-3 pr-space-3">{row.demoSuccesses}</td>
                      <td className="py-space-3 pr-space-3">{row.demoFails}</td>
                      <td className="py-space-3 pr-space-3">{row.demoAbandons}</td>
                      <td className="py-space-3 pr-space-3">{row.signupViews}</td>
                      <td className="py-space-3 pr-space-3">{row.signupDones}</td>
                      <td className="py-space-3 pr-space-3">{row.checkoutStarts}</td>
                      <td className="py-space-3 pr-space-3">{row.demos}</td>
                      <td className="py-space-3 pr-space-3">{row.signups}</td>
                      <td className="py-space-3">{row.paying}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </PageShell>
  );
}
