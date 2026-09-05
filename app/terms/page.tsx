export default function TermsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">Terms</h1>
      <p className="max-w-measure text-small">Last updated: 5 September 2026</p>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">The service</h2>
        <p className="text-body">
          Skupost writes text for social posts from a product page you paste or
          details you type. It does not create images or video. Generated text
          is not legal, medical, or financial advice.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Plans</h2>
        <p className="text-body">
          Paid plans renew each month until you cancel in Polar. After you
          cancel you keep access until the end of the current period. We do
          not keep generating after that period ends.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Refunds</h2>
        <p className="text-body">
          If you are not satisfied in the first 7 days of a paid plan, email{" "}
          <a className="underline" href="mailto:hello@skupost.com">
            hello@skupost.com
          </a>{" "}
          and we will refund that period. After 7 days we do not refund unused
          generations or remaining days in the period.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Your use</h2>
        <p className="text-body">
          Product links you submit must be public pages you are allowed to use.
          Review every post before you publish it. We do not guarantee that
          generated text is accurate, original, or a fit for ads or platform
          rules. You are responsible for what you post.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">When generation fails</h2>
        <p className="text-body">
          AI providers can be down or slow. A failed run does not count against
          your limit. Try Generate posts again. We do not pay damages for
          downtime or a missed campaign.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Contact</h2>
        <p className="text-body">
          Questions about these terms:{" "}
          <a className="underline" href="mailto:hello@skupost.com">
            hello@skupost.com
          </a>
          .
        </p>
      </section>
    </main>
  );
}
