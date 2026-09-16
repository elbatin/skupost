"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { GeneratePostsButton, type GeneratePhase } from "@/components/ui/GeneratePostsButton";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { CopyToolbar } from "@/components/CopyToolbar";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  GENERATE_MESSAGES,
  LIMIT_MESSAGES,
  type BrandTone,
  type GenerateErrorCode,
  type LimitKind,
} from "@/lib/ai/types";
import { LIMIT_UPGRADE, parseLimitKind, type LimitUpgrade } from "@/lib/billing/limits";
import { LimitUpgradeAction } from "@/components/LimitUpgradeAction";
import type { GenerationOutput } from "@/lib/ai/schema";
import { GenerationCards } from "@/lib/generation-cards";
import { amazonProductUrl } from "@/lib/extract/amazon-url";
import { EXTRACT_MESSAGES, type ExtractErrorCode, type ProductDraft } from "@/lib/extract/types";
import { DRAFT_STORAGE_KEY } from "@/lib/claim/storage";
import { createClient } from "@/lib/supabase/client";

const emptyDraft: ProductDraft = {
  title: "",
  description: null,
  price: null,
  currency: null,
  image_url: null,
  brand: null,
};

const TONE_HINT: Record<BrandTone, string> = {
  direct: "Direct: short, plain lines. Say the benefit, then the ask.",
  playful: "Playful: a little wit. Keep the product the point.",
  premium: "Premium: calm, precise. Fewer words, more weight.",
};

export function GenerateForm({
  initialTone = "direct",
  signedIn = false,
  usage,
}: {
  initialTone?: BrandTone;
  signedIn?: boolean;
  usage?: ReactNode;
}) {
  const [link, setLink] = useState("");
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [tone, setTone] = useState<BrandTone>(initialTone);
  const [extracting, setExtracting] = useState(false);
  const [phase, setPhase] = useState<GeneratePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [limitKind, setLimitKind] = useState<LimitKind | null>(null);
  const [upgrade, setUpgrade] = useState<LimitUpgrade | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [authed, setAuthed] = useState(signedIn);
  const resultsRef = useRef<HTMLDivElement>(null);
  const voiceRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setAuthed(signedIn);
  }, [signedIn]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ProductDraft>;
      if (!parsed.title?.trim()) return;
      setDraft({
        title: parsed.title.trim(),
        description: parsed.description?.trim() || null,
        price: parsed.price?.trim() || null,
        currency: parsed.currency?.trim() || null,
        image_url: parsed.image_url?.trim() || null,
        brand: parsed.brand?.trim() || null,
      });
      setDetailsOpen(true);
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (signedIn) return;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setAuthed(Boolean(data.session?.user));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, [signedIn]);

  function setField<K extends keyof ProductDraft>(key: K, value: string) {
    setDraft((current) => ({
      ...current,
      [key]: value.trim() ? value : key === "title" ? value : null,
    }));
  }

  function clearLimit() {
    setLimitKind(null);
    setUpgrade(null);
  }

  async function onFillFromLink(event: FormEvent) {
    event.preventDefault();
    setError(null);
    clearLimit();
    const amazon = amazonProductUrl(link);
    if (amazon?.searchOnly) {
      setError(EXTRACT_MESSAGES.no_title);
      return;
    }
    const extractUrl = amazon && !amazon.searchOnly ? amazon.href : link;
    if (amazon && extractUrl !== link) setLink(extractUrl);
    setExtracting(true);
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: extractUrl }),
      });
      if (response.status === 429) {
        setError(EXTRACT_MESSAGES.rate_limited);
        return;
      }
      const raw = await response.text();
      let payload: {
        product?: ProductDraft;
        error?: { code: ExtractErrorCode; message: string };
      } = {};
      if (raw.trim()) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          setError(EXTRACT_MESSAGES.fetch_failed);
          return;
        }
      }
      if (!response.ok || !payload.product) {
        const code = payload.error?.code;
        if (
          code === "blocked_by_site" ||
          code === "no_title" ||
          code === "fetch_failed" ||
          code === "timeout"
        ) {
          setDetailsOpen(true);
          window.setTimeout(() => {
            descriptionRef.current?.focus();
            descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 50);
        }
        setError(payload.error?.message ?? EXTRACT_MESSAGES.fetch_failed);
        return;
      }
      setDraft(payload.product);
      const filled =
        Boolean(payload.product.title?.trim()) &&
        Boolean(payload.product.description?.trim() || payload.product.price?.trim());
      const thin = (payload.product.description?.trim().length ?? 0) < 80;
      setDetailsOpen(!filled || thin);
      window.setTimeout(() => {
        if (thin) {
          descriptionRef.current?.focus();
          descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          voiceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 50);
    } catch {
      setError(EXTRACT_MESSAGES.fetch_failed);
    } finally {
      setExtracting(false);
    }
  }

  async function onGeneratePosts() {
    if (!draft.title.trim()) {
      setError(GENERATE_MESSAGES.missing_name);
      setDetailsOpen(true);
      return;
    }
    setPhase("writing");
    setError(null);
    clearLimit();
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: draft, tone }),
      });
      const raw = await response.text();
      let payload: {
        posts?: GenerationOutput;
        generationId?: string | null;
        error?: {
          code: GenerateErrorCode;
          message: string;
          kind?: LimitKind;
          upgrade?: LimitUpgrade | null;
        };
      } = {};
      if (raw.trim()) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          setError(GENERATE_MESSAGES.provider_error);
          setPhase("idle");
          return;
        }
      }
      if (payload.error?.code === "limit_reached") {
        const kind = parseLimitKind(payload.error.kind) ?? "free";
        setLimitKind(kind);
        setUpgrade(payload.error.upgrade ?? LIMIT_UPGRADE[kind]);
        setError(payload.error.message ?? LIMIT_MESSAGES[kind]);
        setPhase("idle");
        return;
      }
      if (response.status === 429) {
        setError(GENERATE_MESSAGES.rate_limited);
        setPhase("idle");
        return;
      }
      if (!response.ok || !payload.posts) {
        const code = payload.error?.code;
        setError(
          payload.error?.message ??
            (code === "timeout" ? GENERATE_MESSAGES.timeout : GENERATE_MESSAGES.provider_error),
        );
        setPhase("idle");
        return;
      }
      setPosts(payload.posts);
      setGenerationId(payload.generationId ?? null);
      setPhase("done");
      window.setTimeout(() => {
        setPhase("idle");
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    } catch {
      setError(GENERATE_MESSAGES.provider_error);
      setPhase("idle");
    }
  }

  const filledHint = draft.title.trim()
    ? `Ready: ${draft.title.trim()}`
    : "Fill from a link, or enter the product name by hand.";
  const thinInput =
    Boolean(draft.title.trim()) && (draft.description?.trim().length ?? 0) < 80;

  return (
    <div className="flex min-w-0 flex-col gap-space-6">
      <form onSubmit={onFillFromLink} className="flex w-full flex-col gap-space-4">
        <Input
          id="product-link"
          variant="url"
          label="Product link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="https://www.amazon.com/dp/…"
          disabled={extracting}
        />
        <Button type="submit" variant="primary" fullWidth loading={extracting}>
          {extracting ? "Filling…" : "Fill from link"}
        </Button>
      </form>

      {error ? (
        <ErrorState
          title={limitKind ? "Generation limit reached" : "Could not finish that step"}
          body={error}
          action={upgrade ? <LimitUpgradeAction upgrade={upgrade} /> : undefined}
        />
      ) : null}

      <button
        type="button"
        className="w-fit text-small font-semibold underline"
        onClick={() => setDetailsOpen((open) => !open)}
        aria-expanded={detailsOpen}
      >
        {detailsOpen ? "Hide details" : "Enter details by hand"}
      </button>
      {draft.title.trim() ? (
        <div className="flex min-w-0 flex-col gap-space-2">
          {draft.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={draft.image_url}
              alt=""
              className="max-h-40 w-full max-w-xs rounded-md border border-border-subtle object-contain bg-paper"
            />
          ) : null}
          <p className="font-heading text-h3 font-semibold break-words">{draft.title.trim()}</p>
          {draft.price ? (
            <p className="text-small">
              {draft.price}
              {draft.currency ? ` ${draft.currency}` : ""}
              {draft.brand ? ` · ${draft.brand}` : ""}
            </p>
          ) : draft.brand ? (
            <p className="text-small">{draft.brand}</p>
          ) : null}
          {draft.description ? (
            <p className="text-small break-words">{draft.description.slice(0, 420)}{draft.description.length > 420 ? "…" : ""}</p>
          ) : null}
          <p className="text-small">
            Filled:{" "}
            {[
              "name",
              draft.description ? "description" : null,
              draft.price ? "price" : null,
              draft.currency ? "currency" : null,
              draft.brand ? "brand" : null,
              draft.image_url ? "image" : null,
            ]
              .filter(Boolean)
              .join(", ")}
            .
          </p>
        </div>
      ) : (
        <p className="text-small">{filledHint}</p>
      )}
      {thinInput ? (
        <p className="text-small">
          This listing is thin. Add a short description by hand, then Generate — the posts stay closer to the product.
        </p>
      ) : null}
      {draft.title.trim() && !draft.price?.trim() ? (
        <p className="text-small">
          No price on this page. Add it by hand if you want ads and captions to mention cost.
        </p>
      ) : null}

      {detailsOpen ? (
        <Card>
          <h2 className="font-heading text-h2 font-semibold">Product details</h2>
          <p className="mt-space-2 max-w-measure text-small">
            Edit what we filled from the link, or paste the listing by hand if the shop blocked the read.
          </p>
          <div className="mt-space-5 flex flex-col gap-space-4">
            <Input
              id="title"
              label="Product name"
              value={draft.title}
              onChange={(event) => setField("title", event.target.value)}
              required
            />
            <Textarea
              id="description"
              label="Description"
              ref={descriptionRef}
              value={draft.description ?? ""}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="Paste the listing bullets or a short product description."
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
      ) : null}

      <div ref={voiceRef} className="flex flex-col gap-space-4">
        <label htmlFor="tone" className="text-small font-semibold text-ink">
          Voice
        </label>
        <select
          id="tone"
          value={tone}
          onChange={(event) => setTone(event.target.value as BrandTone)}
          className="w-full max-w-full min-w-0 rounded-sm border border-border-subtle bg-paper px-space-3 py-space-2 text-body text-ink"
        >
          <option value="direct">Direct</option>
          <option value="playful">Playful</option>
          <option value="premium">Premium</option>
        </select>
        <p className="text-small">{TONE_HINT[tone]}</p>
        <p className="text-small">Default voice is on Settings. This run uses the voice selected here.</p>
        {usage}
        {draft.title.trim() ? (
          <p className="text-small">Looks right? Generate posts writes a week of copy from this product.</p>
        ) : null}
        <GeneratePostsButton
          type="button"
          phase={phase}
          onClick={onGeneratePosts}
          className="w-full"
        />
        {phase === "writing" ? <p className="text-small">Writing posts…</p> : null}
      </div>

      {posts ? (
        <div ref={resultsRef} className="flex min-w-0 flex-col gap-space-5">
          {draft.title.trim() ? (
            <p className="font-heading text-h3 font-semibold break-words">
              Week for {draft.title.trim()}
            </p>
          ) : null}
          <CopyToolbar posts={posts} />
          <GenerationCards posts={posts} />
          {generationId ? (
            <>
              <CopyButton
                text={`${window.location.origin}/p/${generationId}`}
                idleLabel="Copy link to share"
                doneLabel="Copied"
              />
              {authed ? (
                <>
                  <a href="/history" className="text-small underline">
                    View in history
                  </a>
                  <p className="text-small">
                    The share link is private until you mark the run Public in History.
                  </p>
                </>
              ) : (
                <a href={`/login?claim=${generationId}`} className="text-small underline">
                  Log in to claim these posts
                </a>
              )}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
