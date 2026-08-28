"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { EXTRACT_MESSAGES, type ExtractErrorCode, type ProductDraft } from "@/lib/extract/types";

const emptyDraft: ProductDraft = {
  title: "",
  description: null,
  price: null,
  currency: null,
  image_url: null,
  brand: null,
};

export function GenerateForm() {
  const [link, setLink] = useState("");
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setField<K extends keyof ProductDraft>(key: K, value: string) {
    setDraft((current) => ({
      ...current,
      [key]: value.trim() ? value : key === "title" ? value : null,
    }));
  }

  async function onGenerate(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      if (response.status === 429) {
        setError(EXTRACT_MESSAGES.rate_limited);
        return;
      }
      const payload = (await response.json()) as {
        product?: ProductDraft;
        error?: { code: ExtractErrorCode; message: string };
      };
      if (!response.ok || !payload.product) {
        setError(payload.error?.message ?? EXTRACT_MESSAGES.fetch_failed);
        return;
      }
      setDraft(payload.product);
    } catch {
      setError(EXTRACT_MESSAGES.fetch_failed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-space-6">
      <form onSubmit={onGenerate} className="flex flex-col items-start gap-space-4">
        <Input
          id="product-link"
          variant="url"
          label="Product link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="https://"
          required
        />
        <Button type="submit" loading={loading}>
          {loading ? "Generating…" : "Generate"}
        </Button>
      </form>

      {error ? <ErrorState title="Could not read that page" body={error} /> : null}

      <Card>
        <h2 className="font-heading text-h2 font-semibold">Product details</h2>
        <p className="mt-space-2 max-w-measure text-small">
          Paste a link and press Generate, or type the details by hand.
        </p>
        <div className="mt-space-5 flex flex-col gap-space-4">
          <Input
            id="title"
            label="Product name"
            value={draft.title}
            onChange={(event) => setField("title", event.target.value)}
            required
          />
          <Input
            id="description"
            label="Description"
            value={draft.description ?? ""}
            onChange={(event) => setField("description", event.target.value)}
          />
          <Input
            id="price"
            label="Price"
            value={draft.price ?? ""}
            onChange={(event) => setField("price", event.target.value)}
          />
          <Input
            id="currency"
            label="Currency"
            value={draft.currency ?? ""}
            onChange={(event) => setField("currency", event.target.value)}
          />
          <Input
            id="image_url"
            variant="url"
            label="Image link"
            value={draft.image_url ?? ""}
            onChange={(event) => setField("image_url", event.target.value)}
          />
          <Input
            id="brand"
            label="Brand"
            value={draft.brand ?? ""}
            onChange={(event) => setField("brand", event.target.value)}
          />
        </div>
      </Card>
    </div>
  );
}
