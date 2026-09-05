export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">Privacy</h1>
      <p className="max-w-measure text-small">Last updated: 5 September 2026</p>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">What we collect</h2>
        <p className="text-body">
          If you create an account we store your email. When you generate posts
          we store the product links and product details you submit, and the
          text we generate. Payment is handled by Polar as merchant of record.
          We do not see or store card numbers.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Unsigned demo</h2>
        <p className="text-body">
          For the landing-page demo we store a hash of your IP address, not the
          IP itself, for 24 hours so we can apply the one-demo limit. After
          that window the hash is unused for the limit check.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Who else sees data</h2>
        <p className="text-body">
          Supabase hosts the database and sign-in. Polar processes
          subscriptions. AI providers receive product details you submit so
          they can write the posts. We do not use those providers as a store
          of your product catalog. We do not sell your data.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Cookies</h2>
        <p className="text-body">
          We use cookies only to keep you signed in. We do not run ads or
          advertising trackers.
        </p>
      </section>

      <section className="flex max-w-measure flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Your account</h2>
        <p className="text-body">
          To delete your account and the generations stored with it, email{" "}
          <a className="underline" href="mailto:hello@skupost.com">
            hello@skupost.com
          </a>{" "}
          from the address on the account. We will delete that data. Polar may
          keep payment records they are required to keep.
        </p>
      </section>
    </main>
  );
}
