"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LabelCard } from "@/components/ui/LabelCard";
import { GENERATE_MESSAGES, type BrandTone, type GenerateErrorCode } from "@/lib/ai/types";
import type { GenerationOutput } from "@/lib/ai/schema";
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
  const [tone, setTone] = useState<BrandTone>("direct");
  const [extracting, setExtracting] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);

  function setField<K extends keyof ProductDraft>(key: K, value: string) {
    setDraft((current) => ({
      ...current,
      [key]: value.trim() ? value : key === "title" ? value : null,
    }));
  }

  async function onFillFromLink(event: FormEvent) {
    event.preventDefault();
    setExtracting(true);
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
      setExtracting(false);
    }
  }

  async function onGeneratePosts() {
    if (!draft.title.trim()) {
      setError(GENERATE_MESSAGES.missing_name);
      return;
    }
    setWriting(true);
    setError(null);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: draft, tone }),
      });
      if (response.status === 429) {
        setError(GENERATE_MESSAGES.rate_limited);
        return;
      }
      const payload = (await response.json()) as {
        posts?: GenerationOutput;
        error?: { code: GenerateErrorCode; message: string };
      };
      if (!response.ok || !payload.posts) {
        setError(payload.error?.message ?? GENERATE_MESSAGES.provider_error);
        return;
      }
      setPosts(payload.posts);
    } catch {
      setError(GENERATE_MESSAGES.provider_error);
    } finally {
      setWriting(false);
    }
  }

  return (
    <div className="flex flex-col gap-space-6">
      <form onSubmit={onFillFromLink} className="flex flex-col items-start gap-space-4">
        <Input
          id="product-link"
          variant="url"
          label="Product link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="https://"
        />
        <Button type="submit" variant="secondary" loading={extracting}>
          {extracting ? "Filling…" : "Fill from link"}
        </Button>
      </form>

      {error ? <ErrorState title="Could not finish that step" body={error} /> : null}

      <Card>
        <h2 className="font-heading text-h2 font-semibold">Product details</h2>
        <p className="mt-space-2 max-w-measure text-small">
          Paste a link and press Fill from link, or type the details by hand.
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
          <label htmlFor="tone" className="text-small font-semibold text-ink">
            Voice
          </label>
          <select
            id="tone"
            value={tone}
            onChange={(event) => setTone(event.target.value as BrandTone)}
            className="w-fit rounded-sm border border-border-subtle bg-paper px-space-3 py-space-2 text-body text-ink"
          >
            <option value="direct">Direct</option>
            <option value="playful">Playful</option>
            <option value="premium">Premium</option>
          </select>
          <Button type="button" loading={writing} onClick={onGeneratePosts}>
            {writing ? "Generating posts…" : "Generate posts"}
          </Button>
        </div>
      </Card>

      {posts ? (
        <div className="flex flex-col gap-space-4">
          {posts.reels.map((reel, index) => (
            <LabelCard key={`reel-${index}`} sku={`REEL ${index + 1}`}>
              <p>{reel.hook}</p>
              <p className="mt-space-2">{reel.script}</p>
              <CopyButton text={[reel.hook, reel.script, reel.cta].join("\n")} />
            </LabelCard>
          ))}
          <LabelCard sku="CAROUSEL">
            {posts.carousel.slides.map((slide) => (
              <p key={slide.headline} className="mt-space-2">
                {slide.headline}: {slide.body}
              </p>
            ))}
            <CopyButton text={posts.carousel.caption} />
          </LabelCard>
          {posts.stories.map((story, index) => (
            <LabelCard key={`story-${index}`} sku={`STORY ${index + 1}`}>
              <p>{story.idea}</p>
              <p className="mt-space-2">{story.text}</p>
              <CopyButton text={`${story.idea}\n${story.text}`} />
            </LabelCard>
          ))}
          {posts.captions.map((caption) => (
            <LabelCard key={caption.platform} sku={caption.platform.toUpperCase()}>
              <p>{caption.text}</p>
              <CopyButton text={caption.text} />
            </LabelCard>
          ))}
          {posts.ad_copy.map((ad, index) => (
            <LabelCard key={`ad-${index}`} sku={`AD ${index + 1}`}>
              <p>{ad.headline}</p>
              <p className="mt-space-2">{ad.primary_text}</p>
              <CopyButton text={`${ad.headline}\n${ad.primary_text}`} />
            </LabelCard>
          ))}
        </div>
      ) : null}
    </div>
  );
}
