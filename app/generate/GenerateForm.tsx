"use client";

import Link from "next/link";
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
  type LimitKind,
} from "@/lib/ai/types";
import { LIMIT_UPGRADE, parseLimitKind, type LimitUpgrade } from "@/lib/billing/limits";
import { LimitUpgradeAction } from "@/components/LimitUpgradeAction";
import type { GenerationOutput } from "@/lib/ai/schema";
import { GenerationCards } from "@/lib/generation-cards";
import { amazonProductUrl } from "@/lib/extract/amazon-url";
import { currencyFromHost } from "@/lib/extract/currency";
import { EXTRACT_MESSAGES, type ProductDraft } from "@/lib/extract/types";
import { isOpenHandEntryReason } from "@/lib/extract/hand-entry";
import { DRAFT_STORAGE_KEY, DRAFT_URL_STORAGE_KEY } from "@/lib/claim/storage";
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
  direct: "Direct: short, plain lines. Say the benefit, then the ask. Writing style — not spoken audio.",
  playful: "Playful: a little wit. Keep the product the point.",
  premium: "Premium: calm, precise. Fewer words, more weight.",
};

export function GenerateForm({
  initialTone = "direct",
  signedIn = false,
  usage,
  initialUrl = "",
  initialReason = "",
}: {
  initialTone?: BrandTone;
  signedIn?: boolean;
  usage?: ReactNode;
  initialUrl?: string;
  initialReason?: string;
}) {
  const [link, setLink] = useState(initialUrl);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [tone, setTone] = useState<BrandTone>(initialTone);
  const [extracting, setExtracting] = useState(false);
  const [phase, setPhase] = useState<GeneratePhase>("idle");
  const [error, setError] = useState<string | null>(() =>
    isOpenHandEntryReason(initialReason) ? EXTRACT_MESSAGES[initialReason] : null,
  );
  const [errorCode, setErrorCode] = useState<string | null>(() =>
    isOpenHandEntryReason(initialReason) ? initialReason : null,
  );
  const [limitKind, setLimitKind] = useState<LimitKind | null>(null);
  const [upgrade, setUpgrade] = useState<LimitUpgrade | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(
    isOpenHandEntryReason(initialReason) ||
      initialReason === "thin_listing" ||
      initialReason === "hand_entry",
  );
  const [authed, setAuthed] = useState(signedIn);
  const resultsRef = useRef<HTMLDivElement>(null);
  const voiceRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const skipAutoFill = useRef(false);
  const autoFillRan = useRef(false);

  useEffect(() => {
    setAuthed(signedIn);
  }, [signedIn]);

  useEffect(() => {
    let fromDraft = false;
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProductDraft> & { url?: string };
        const storedUrl = parsed.url?.trim() || "";
        const sameProduct = !initialUrl || storedUrl === initialUrl;
        if (parsed.title?.trim() && sameProduct) {
          fromDraft = true;
          skipAutoFill.current = true;
          setDraft({
            title: parsed.title.trim(),
            description: parsed.description?.trim() || null,
            price: parsed.price?.trim() || null,
            currency: parsed.currency?.trim() || null,
            image_url: parsed.image_url?.trim() || null,
            brand: parsed.brand?.trim() || null,
          });
          if (parsed.url?.trim() && !initialUrl) setLink(parsed.url.trim());
          setDetailsOpen(true);
        }
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
    if (!fromDraft) {
      try {
        const storedUrl = sessionStorage.getItem(DRAFT_URL_STORAGE_KEY);
        if (storedUrl?.trim() && !initialUrl) setLink(storedUrl.trim());
        sessionStorage.removeItem(DRAFT_URL_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
    if (isOpenHandEntryReason(initialReason) || initialReason === "hand_entry") {
      skipAutoFill.current = true;
      if (fromDraft) setDetailsOpen(true);
      else openHandEntry("title");
    }
  }, [initialReason, initialUrl]);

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

  function persistDraft(product: ProductDraft, urlOverride?: string) {
    try {
      const storedUrl = (urlOverride ?? link).trim();
      if (storedUrl) sessionStorage.setItem(DRAFT_URL_STORAGE_KEY, storedUrl);
      if (!product.title.trim()) {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          title: product.title.trim(),
          description: product.description?.trim() || null,
          price: product.price?.trim() || null,
          currency: product.currency?.trim() || null,
          image_url: product.image_url?.trim() || null,
          brand: product.brand?.trim() || null,
          url: storedUrl || undefined,
        }),
      );
    } catch {
      /* ignore quota */
    }
  }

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

  function openHandEntry(focus: "title" | "description" = "title") {
    setDetailsOpen(true);
    window.setTimeout(() => {
      if (focus === "title") {
        const name = document.getElementById("title");
        if (name instanceof HTMLInputElement) {
          name.focus();
          name.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
      descriptionRef.current?.focus();
      descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  }

  async function fillFromLink(rawUrl: string) {
    setError(null);
    setErrorCode(null);
    clearLimit();
    if (!rawUrl.trim()) {
      persistDraft(emptyDraft);
      setError(EXTRACT_MESSAGES.invalid_url);
      setErrorCode("invalid_url");
      openHandEntry("title");
      return;
    }
    const amazon = amazonProductUrl(rawUrl);
    const extractUrl = amazon && !amazon.searchOnly ? amazon.href : rawUrl;
    if (amazon && extractUrl !== rawUrl) setLink(extractUrl);
    try {
      sessionStorage.setItem(DRAFT_URL_STORAGE_KEY, extractUrl);
    } catch {
      /* ignore quota */
    }
    if (amazon?.searchOnly) {
      persistDraft(emptyDraft, extractUrl);
      setError(EXTRACT_MESSAGES.no_title);
      setErrorCode("no_title");
      openHandEntry("title");
      return;
    }
    setExtracting(true);
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: extractUrl }),
      });
      if (response.status === 429) {
        persistDraft(emptyDraft, extractUrl);
        setError(EXTRACT_MESSAGES.rate_limited);
        setErrorCode("rate_limited");
        openHandEntry("title");
        return;
      }
      const raw = await response.text();
      let payload: {
        product?: ProductDraft;
        error?: { code: string; message: string };
      } = {};
      if (raw.trim()) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          persistDraft(emptyDraft, extractUrl);
          openHandEntry("title");
          setError(EXTRACT_MESSAGES.fetch_failed);
          setErrorCode("fetch_failed");
          return;
        }
      }
      if (!response.ok || !payload.product) {
        persistDraft(emptyDraft, extractUrl);
        const rawCode = String(payload.error?.code ?? "");
        const code = rawCode === "csrf" ? "fetch_failed" : (payload.error?.code ?? "fetch_failed");
        openHandEntry("title");
        setError(
          rawCode === "csrf"
            ? EXTRACT_MESSAGES.fetch_failed
            : (payload.error?.message ?? EXTRACT_MESSAGES.fetch_failed),
        );
        setErrorCode(isOpenHandEntryReason(code) ? code : "fetch_failed");
        return;
      }
      setDraft(payload.product);
      persistDraft(payload.product, extractUrl);
      const filled =
        Boolean(payload.product.title?.trim()) &&
        Boolean(payload.product.description?.trim() || payload.product.price?.trim());
      const descLen = payload.product.description?.trim().length ?? 0;
      const thin = descLen < 24 && !payload.product.price?.trim();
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
      persistDraft(emptyDraft, extractUrl);
      openHandEntry("title");
      setError(EXTRACT_MESSAGES.fetch_failed);
      setErrorCode("fetch_failed");
    } finally {
      setExtracting(false);
    }
  }

  async function onFillFromLink(event: FormEvent) {
    event.preventDefault();
    await fillFromLink(link);
  }

  useEffect(() => {
    if (autoFillRan.current || skipAutoFill.current || !initialUrl) return;
    if (isOpenHandEntryReason(initialReason) || initialReason === "hand_entry") {
      return;
    }
    autoFillRan.current = true;
    void fillFromLink(initialUrl);
  }, [initialUrl, initialReason]);

  async function onGeneratePosts() {
    if (!draft.title.trim()) {
      setError(GENERATE_MESSAGES.missing_name);
      setErrorCode("missing_name");
      setDetailsOpen(true);
      return;
    }
    let inferredCurrency: string | null = null;
    if (draft.price?.trim() && !draft.currency?.trim()) {
      try {
        inferredCurrency = currencyFromHost(new URL(link.trim()).hostname) ?? "USD";
      } catch {
        inferredCurrency = "USD";
      }
    }
    const product: ProductDraft = {
      ...draft,
      title: draft.title.trim(),
      currency: inferredCurrency ?? draft.currency,
    };
    if (product.currency !== draft.currency) {
      setDraft(product);
    }
    persistDraft(product);
    setPhase("writing");
    setError(null);
    setErrorCode(null);
    clearLimit();
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product, tone }),
      });
      const raw = await response.text();
      let payload: {
        posts?: GenerationOutput;
        generationId?: string | null;
        error?: {
          code: string;
          message: string;
          kind?: LimitKind;
          upgrade?: LimitUpgrade | null;
        };
      } = {};
      if (raw.trim()) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          persistDraft(product);
          setError(GENERATE_MESSAGES.provider_error);
          setErrorCode("provider_error");
          setPhase("idle");
          return;
        }
      }
      if (payload.error?.code === "limit_reached") {
        persistDraft(product);
        const kind = parseLimitKind(payload.error.kind) ?? "free";
        setLimitKind(kind);
        setUpgrade(payload.error.upgrade ?? LIMIT_UPGRADE[kind]);
        setError(payload.error.message ?? LIMIT_MESSAGES[kind]);
        setErrorCode("limit_reached");
        setPhase("idle");
        return;
      }
      if (payload.error?.code === "demo_limit" || payload.error?.code === "demo_unavailable") {
        persistDraft(product);
        setError(
          payload.error.message ??
            (payload.error.code === "demo_limit"
              ? GENERATE_MESSAGES.demo_limit
              : GENERATE_MESSAGES.demo_unavailable),
        );
        setErrorCode(payload.error.code);
        setPhase("idle");
        return;
      }
      if (response.status === 429) {
        persistDraft(product);
        setError(GENERATE_MESSAGES.rate_limited);
        setErrorCode("rate_limited");
        setPhase("idle");
        return;
      }
      if (!response.ok || !payload.posts) {
        persistDraft(product);
        const rawCode = String(payload.error?.code ?? "");
        const code = rawCode === "csrf" ? "provider_error" : payload.error?.code;
        setError(
          rawCode === "csrf"
            ? GENERATE_MESSAGES.provider_error
            : payload.error?.message ??
              (code === "timeout" ? GENERATE_MESSAGES.timeout : GENERATE_MESSAGES.provider_error),
        );
        setErrorCode(code ?? "provider_error");
        setPhase("idle");
        return;
      }
      persistDraft(product);
      setPosts(payload.posts);
      setGenerationId(payload.generationId ?? null);
      setPhase("done");
      window.setTimeout(() => {
        setPhase("idle");
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    } catch {
      persistDraft(product);
      setError(GENERATE_MESSAGES.provider_error);
      setErrorCode("provider_error");
      setPhase("idle");
    }
  }

  const filledHint = draft.title.trim()
    ? `Ready: ${draft.title.trim()}`
    : "Fill from a link, or enter the product name by hand.";
  const thinInput =
    Boolean(draft.title.trim()) &&
    (draft.description?.trim().length ?? 0) < 24 &&
    !draft.price?.trim();
  const skipFill = errorCode === "blocked_by_site";

  return (
    <div className="flex min-w-0 flex-col gap-space-6">
      <form onSubmit={onFillFromLink} className="flex w-full flex-col gap-space-4">
        <Input
          id="product-link"
          variant="url"
          enterKeyHint="go"
          label="Product link"
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            if (errorCode === "blocked_by_site") {
              setError(null);
              setErrorCode(null);
            }
          }}
          placeholder="https://www.allbirds.com/products/mens-tree-runners"
          disabled={extracting}
        />
        <Button
          type="submit"
          variant="primary"
          fullWidth
          loading={extracting}
          disabled={extracting || skipFill}
        >
          {extracting ? "Filling…" : skipFill ? "Type the listing below" : "Fill from link"}
        </Button>
      </form>

      {error ? (
        <ErrorState
          title={
            limitKind
              ? "Generation limit reached"
              : errorCode === "demo_limit" || errorCode === "demo_unavailable"
                ? "Log in to keep generating"
                : isOpenHandEntryReason(errorCode) &&
                    error === EXTRACT_MESSAGES[errorCode]
                  ? "Enter the product by hand"
                  : "Could not finish that step"
          }
          body={error}
          action={
            upgrade ? (
              <LimitUpgradeAction upgrade={upgrade} />
            ) : errorCode === "demo_limit" || errorCode === "demo_unavailable" ? (
              <Link
                href="/login?next=/generate"
                className="inline-flex w-fit rounded-md border border-border-subtle px-space-4 py-space-2 text-body font-semibold"
              >
                Log in
              </Link>
            ) : undefined
          }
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
              {" · from the listing"}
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
              placeholder="USD"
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
          Writing style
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
        <p className="text-small">
          This is how the posts are written — Direct, Playful, or Premium. There is no audio. Default
          style is on Settings.
        </p>
        {usage}
        {draft.title.trim() ? (
          <p className="text-small">Looks right? Generate posts writes a week of copy from this product.</p>
        ) : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void onGeneratePosts();
          }}
        >
          <GeneratePostsButton phase={phase} className="w-full" />
        </form>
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
