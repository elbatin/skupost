import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LabelCard } from "@/components/ui/LabelCard";

function Swatch({
  name,
  className,
  note,
}: {
  name: string;
  className: string;
  note: string;
}) {
  return (
    <div className="flex items-center gap-space-3">
      <div className={`size-12 rounded-sm border border-border-subtle ${className}`} />
      <div>
        <p className="font-mono text-mono-label uppercase tracking-[0.06em]">{name}</p>
        <p className="text-small">{note}</p>
      </div>
    </div>
  );
}

export default function StyleguidePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-space-8 px-space-6 py-space-8">
      <header className="flex flex-col gap-space-3">
        <h1 className="font-heading text-h1 font-bold">Styleguide</h1>
        <p className="max-w-measure text-body">
          Developer reference. One primary button per screen. Signal is only for
          that button. Alert is only for input errors and error titles.
        </p>
      </header>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Color</h2>
        <Swatch name="ink" className="bg-ink" note="Text and dark surfaces." />
        <Swatch name="paper" className="bg-paper" note="Page background." />
        <Swatch
          name="signal"
          className="bg-signal"
          note="Primary button fill only."
        />
        <Swatch
          name="kraft"
          className="bg-kraft"
          note="Secondary surfaces, used sparingly."
        />
        <Swatch
          name="alert"
          className="bg-alert"
          note="Input error text and border, error title only."
        />
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Type</h2>
        <p className="font-heading text-display font-bold">Display</p>
        <p className="font-heading text-h1 font-bold">Heading one</p>
        <p className="font-heading text-h2 font-semibold">Heading two</p>
        <p className="font-heading text-h3 font-semibold">Heading three</p>
        <p className="max-w-measure text-body">
          Body copy for reading. A measure of 68 characters keeps a line from
          stretching across the full page so the eye can find the next line.
        </p>
        <p className="text-small">Small helper and error copy.</p>
        <p className="font-mono text-mono-label uppercase tracking-[0.06em]">
          SKU-1048
        </p>
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Space and radius</h2>
        <div className="flex flex-wrap items-end gap-space-2">
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-1 w-space-4 bg-ink" />
            <span className="text-small">1</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-2 w-space-4 bg-ink" />
            <span className="text-small">2</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-3 w-space-4 bg-ink" />
            <span className="text-small">3</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-4 w-space-4 bg-ink" />
            <span className="text-small">4</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-5 w-space-4 bg-ink" />
            <span className="text-small">5</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-6 w-space-4 bg-ink" />
            <span className="text-small">6</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-7 w-space-4 bg-ink" />
            <span className="text-small">7</span>
          </div>
          <div className="flex flex-col items-center gap-space-1">
            <div className="h-space-8 w-space-4 bg-ink" />
            <span className="text-small">8</span>
          </div>
        </div>
        <div className="flex gap-space-4">
          <div className="rounded-sm border border-border-subtle bg-paper px-space-4 py-space-2 text-small">
            radius sm
          </div>
          <div className="rounded-md border border-border-subtle bg-paper px-space-4 py-space-2 text-small shadow-lift">
            radius md
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Button</h2>
        <p className="text-small">One primary button per screen.</p>
        <div className="flex flex-wrap items-center gap-space-3">
          <Button variant="primary">Generate</Button>
          <Button variant="secondary">Save draft</Button>
          <Button variant="ghost">Cancel</Button>
        </div>
        <div className="flex flex-wrap items-center gap-space-3">
          <Button variant="secondary" disabled>
            Generate
          </Button>
          <Button variant="secondary" loading>
            Generating…
          </Button>
        </div>
        <p className="max-w-measure text-small">
          After a run finishes, the result says Generated.
        </p>
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Input</h2>
        <Input id="product-name" label="Product name" defaultValue="Canvas tote" />
        <Input
          id="product-url"
          variant="url"
          label="Product link"
          placeholder="https://"
        />
        <Input
          id="product-url-error"
          variant="url"
          label="Product link"
          defaultValue="not-a-link"
          error="This link is not a valid URL. Paste a full product page address, including https://."
        />
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Card</h2>
        <Card>
          <h3 className="font-heading text-h3 font-semibold">Neutral wrap</h3>
          <p className="mt-space-2 text-body">
            Use this for grouped content that is not a generated post.
          </p>
        </Card>
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Label card</h2>
        <LabelCard sku="SKU-1048 · Canvas tote">
          Hook: Your tote already did the hard part. Open with the weight, then
          the weekend trip.
        </LabelCard>
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Empty</h2>
        <EmptyState />
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Error</h2>
        <ErrorState
          action={<Button variant="secondary">Try Generate again</Button>}
        />
      </section>

      <section className="flex flex-col gap-space-4">
        <h2 className="font-heading text-h2 font-semibold">Copy</h2>
        <CopyButton text="Your tote already did the hard part." />
      </section>
    </main>
  );
}
