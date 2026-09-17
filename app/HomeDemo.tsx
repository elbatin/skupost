"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AiBadge } from "@/components/AiBadge";
import { GeneratePostsButton, type GeneratePhase } from "@/components/ui/GeneratePostsButton";
import { CopyButton } from "@/components/ui/CopyButton";
import { CopyToolbar } from "@/components/CopyToolbar";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LabelCard } from "@/components/ui/LabelCard";
import {
  GENERATE_MESSAGES,
  LIMIT_MESSAGES,
  type BrandTone,
  type LimitKind,
} from "@/lib/ai/types";
import { LIMIT_UPGRADE, parseLimitKind, type LimitUpgrade } from "@/lib/billing/limits";
import { LimitUpgradeAction } from "@/components/LimitUpgradeAction";
import type { GenerationOutput } from "@/lib/ai/schema";
import { CLAIM_STORAGE_KEY, DRAFT_STORAGE_KEY, DRAFT_URL_STORAGE_KEY } from "@/lib/claim/storage";
import { amazonProductUrl } from "@/lib/extract/amazon-url";
import { EXTRACT_MESSAGES, type ProductDraft } from "@/lib/extract/types";
import { isOpenHandEntryReason } from "@/lib/extract/hand-entry";
import { GenerationCards } from "@/lib/generation-cards";
import { createClient } from "@/lib/supabase/client";

export function HomeDemo({
  children,
  signedIn: signedInProp = false,
  tone = "direct",
}: {
  children?: ReactNode;
  signedIn?: boolean;
  tone?: BrandTone;
}) {
  const [signedIn, setSignedIn] = useState(signedInProp);
  const [link, setLink] = useState("");
  const [phase, setPhase] = useState<GeneratePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<LimitUpgrade | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductDraft | null>(null);

  useEffect(() => {
    setSignedIn(signedInProp);
  }, [signedInProp]);

  useEffect(() => {
    if (signedInProp) return;
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session?.user));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, [signedInProp]);

  async function onGenerate(event: FormEvent) {
    event.preventDefault();
    if (!link.trim()) {
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      setError(EXTRACT_MESSAGES.invalid_url);
      setErrorCode("invalid_url");
      return;
    }
    const amazon = amazonProductUrl(link);
    const extractUrl = amazon && !amazon.searchOnly ? amazon.href : link;
    if (amazon && extractUrl !== link) setLink(extractUrl);
    if (amazon?.searchOnly) {
      try {
        sessionStorage.setItem(DRAFT_URL_STORAGE_KEY, extractUrl);
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* ignore quota */
      }
      setError(EXTRACT_MESSAGES.no_title);
      setErrorCode("no_title");
      return;
    }
    const keepUrlOnly = () => {
      try {
        sessionStorage.setItem(DRAFT_URL_STORAGE_KEY, extractUrl);
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* ignore quota */
      }
    };
    keepUrlOnly();
    setPhase("reading");
    setError(null);
    setErrorCode(null);
    setUpgrade(null);
    setPosts(null);
    setGenerationId(null);
    setProduct(null);
    let writing = false;
    let extracted: ProductDraft | null = null;
    try {
      const extractResponse = await fetch("/api/extract", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: extractUrl }),
      });
      if (extractResponse.status === 429) {
        keepUrlOnly();
        setError(EXTRACT_MESSAGES.rate_limited);
        setErrorCode("rate_limited");
        setPhase("idle");
        return;
      }
      const extractRaw = await extractResponse.text();
      let extractPayload: {
        product?: ProductDraft;
        error?: { code: string; message: string };
      } = {};
      if (extractRaw.trim()) {
        try {
          extractPayload = JSON.parse(extractRaw) as typeof extractPayload;
        } catch {
          keepUrlOnly();
          setError(EXTRACT_MESSAGES.fetch_failed);
          setErrorCode("fetch_failed");
          setPhase("idle");
          return;
        }
      }
      if (!extractResponse.ok || !extractPayload.product) {
        keepUrlOnly();
        const rawCode = String(extractPayload.error?.code ?? "");
        const code = rawCode === "csrf" ? "fetch_failed" : (extractPayload.error?.code ?? "fetch_failed");
        setError(
          rawCode === "csrf"
            ? EXTRACT_MESSAGES.fetch_failed
            : (extractPayload.error?.message ?? EXTRACT_MESSAGES.fetch_failed),
        );
        setErrorCode(isOpenHandEntryReason(code) ? code : "fetch_failed");
        setPhase("idle");
        return;
      }

      extracted = extractPayload.product;
      setProduct(extracted);
      const keepDraft = () => {
        if (!extracted) return;
        try {
          sessionStorage.setItem(
            DRAFT_STORAGE_KEY,
            JSON.stringify({ ...extracted, url: extractUrl }),
          );
        } catch {
          /* ignore quota */
        }
      };
      keepDraft();
      if ((extracted.description?.trim().length ?? 0) < 80) {
        setError(
          "This listing barely has a description. Open the editor, add a few lines, then generate — the posts stay closer to the product.",
        );
        setErrorCode("thin_listing");
        setPhase("idle");
        return;
      }
      setPhase("writing");
      writing = true;
      const generateResponse = await fetch("/api/generate", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: extractPayload.product, tone }),
      });
      const generateRaw = await generateResponse.text();
      let generatePayload: {
        posts?: GenerationOutput;
        generationId?: string | null;
        error?: {
          code: string;
          message: string;
          kind?: LimitKind;
          upgrade?: LimitUpgrade | null;
        };
      } = {};
      if (generateRaw.trim()) {
        try {
          generatePayload = JSON.parse(generateRaw) as typeof generatePayload;
        } catch {
          keepDraft();
          setError(GENERATE_MESSAGES.provider_error);
          setErrorCode("provider_error");
          setPhase("idle");
          return;
        }
      }
      if (generatePayload.error?.code === "limit_reached") {
        keepDraft();
        const kind = parseLimitKind(generatePayload.error.kind) ?? "free";
        setUpgrade(generatePayload.error.upgrade ?? LIMIT_UPGRADE[kind]);
        setError(generatePayload.error.message ?? LIMIT_MESSAGES[kind]);
        setErrorCode("limit_reached");
        setPhase("idle");
        return;
      }
      if (generatePayload.error?.code === "demo_limit" || generatePayload.error?.code === "demo_unavailable") {
        keepDraft();
        setError(
          generatePayload.error.message ??
            (generatePayload.error.code === "demo_limit"
              ? GENERATE_MESSAGES.demo_limit
              : GENERATE_MESSAGES.demo_unavailable),
        );
        setErrorCode(generatePayload.error.code);
        setPhase("idle");
        return;
      }
      if (String(generatePayload.error?.code ?? "") === "csrf") {
        keepDraft();
        setError(GENERATE_MESSAGES.provider_error);
        setErrorCode("provider_error");
        setPhase("idle");
        return;
      }
      if (!generateResponse.ok || !generatePayload.posts) {
        keepDraft();
        const rawCode = String(generatePayload.error?.code ?? "");
        const code = rawCode === "csrf" ? "provider_error" : (generatePayload.error?.code ?? "provider_error");
        setError(
          rawCode === "csrf"
            ? GENERATE_MESSAGES.provider_error
            : (generatePayload.error?.message ?? GENERATE_MESSAGES.provider_error),
        );
        setErrorCode(code);
        setPhase("idle");
        return;
      }

      const id = generatePayload.generationId ?? null;
      setPosts(generatePayload.posts);
      setGenerationId(id);
      if (id && !signedIn) {
        sessionStorage.setItem(CLAIM_STORAGE_KEY, id);
      }
      setPhase("done");
      window.setTimeout(() => setPhase("idle"), 400);
    } catch {
      if (writing) {
        if (extracted) {
          try {
            sessionStorage.setItem(
              DRAFT_STORAGE_KEY,
              JSON.stringify({ ...extracted, url: extractUrl }),
            );
          } catch {
            /* ignore quota */
          }
        }
        setError(GENERATE_MESSAGES.provider_error);
        setErrorCode("provider_error");
      } else {
        keepUrlOnly();
        setError(EXTRACT_MESSAGES.fetch_failed);
        setErrorCode("fetch_failed");
      }
      setPhase("idle");
    }
  }

  const showSignupCta = errorCode === "demo_limit" || errorCode === "demo_unavailable";
  const showLimitCta = errorCode === "limit_reached" && upgrade;
  const firstReel = posts?.reels[0];
  const loginHref = generationId
    ? `/login?claim=${generationId}`
    : product
      ? "/login?next=/generate"
      : "/login";
  const lockTeaser = Boolean(posts && firstReel && !signedIn);
  const editorParams = new URLSearchParams();
  if (link.trim()) editorParams.set("url", link.trim());
  if (errorCode === "thin_listing" || isOpenHandEntryReason(errorCode)) {
    editorParams.set("reason", errorCode);
  } else {
    editorParams.set("reason", "hand_entry");
  }
  const editorQs = editorParams.toString();
  const editorHref = editorQs ? `/generate?${editorQs}` : "/generate";

  return (
      <div className="flex w-full flex-col items-center gap-space-8 text-center">
        <section className="flex min-h-[72vh] w-full flex-col items-center justify-center gap-space-6">
          <AiBadge />
          <h1 className="font-heading text-[2rem] font-bold leading-tight sm:text-h1 md:text-display">
            Paste a product link.
            <br />
            Get a{" "}
            <span className="relative inline-block text-signal">
              week of posts
              <svg
                className="pointer-events-none absolute left-0 top-full mt-[-4px] h-[10px] w-full"
                viewBox="0 0 170 30"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M2 9C32.8203 5.34032 108.769 -0.881146 166 3.51047"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </span>
            .
          </h1>
          <p className="max-w-measure text-body">
            Paste a product page URL — Amazon, Shopify, IKEA, Nike, Uniqlo, Hepsiburada, and
            other public listings. Not a search or category page. We read the name, description,
            price, and image, then write seven days of copy. You still shoot the photos.
          </p>
          <form
            onSubmit={onGenerate}
            className="flex w-full max-w-xl flex-col items-center gap-space-4 text-left"
          >
            <div className="w-full">
              <Input
                id="product-link"
                label="Product link"
                variant="url"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder="https://www.amazon.com/dp/…"
                required
                disabled={phase === "reading" || phase === "writing"}
              />
            </div>
            <GeneratePostsButton phase={phase} />
            {phase === "idle" && !posts ? (
              <Link href={editorHref} className="text-small underline">
                Or enter the product by hand
              </Link>
            ) : null}
            {phase === "reading" || phase === "writing" ? (
              <p className="text-small">
                {phase === "reading" ? "Reading product page…" : "Writing posts…"}
              </p>
            ) : null}
            {product ? (
              <div className="flex w-full min-w-0 flex-col gap-space-2 text-left">
                {product.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.image_url}
                    alt=""
                    className="max-h-32 w-full max-w-xs rounded-md border border-border-subtle object-contain bg-paper"
                  />
                ) : null}
                <p className="text-small break-words">
                  Read: {product.title}
                  {product.price ? ` · ${product.price}${product.currency ? ` ${product.currency}` : ""}` : ""}
                  {product.brand ? ` · ${product.brand}` : ""}
                </p>
                {product.description ? (
                  <p className="text-small break-words">
                    {product.description.slice(0, 220)}
                    {product.description.length > 220 ? "…" : ""}
                  </p>
                ) : null}
                <p className="text-small">
                  Filled:{" "}
                  {[
                    "name",
                    product.description ? "description" : null,
                    product.price ? "price" : null,
                    product.currency ? "currency" : null,
                    product.brand ? "brand" : null,
                    product.image_url ? "image" : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  .
                  {product.price
                    ? " Price is from the listing — posts will not invent a different one."
                    : " No price on this page — posts will not invent one."}
                </p>
              </div>
            ) : null}
          </form>
          {error ? (
            <div className="w-full text-left">
              <ErrorState
                title={
                  showLimitCta
                    ? "Generation limit reached"
                    : showSignupCta
                      ? "Log in to keep generating"
                      : errorCode === "thin_listing"
                        ? "Add a short description"
                        : errorCode === "provider_error" || errorCode === "timeout"
                          ? "Could not finish that step"
                          : isOpenHandEntryReason(errorCode)
                            ? "Enter the product by hand"
                            : "Could not finish that step"
                }
                body={error}
                action={
                  showLimitCta && upgrade ? (
                    <LimitUpgradeAction upgrade={upgrade} />
                  ) : showSignupCta ? (
                    <Link
                      href={loginHref}
                      className="inline-flex w-fit rounded-md border border-border-subtle px-space-4 py-space-2 text-body font-semibold"
                    >
                      Log in
                    </Link>
                  ) : (
                    <Link href={editorHref} className="text-small underline">
                      {errorCode === "thin_listing"
                        ? "Open the editor with this product"
                        : errorCode === "provider_error" || errorCode === "timeout"
                          ? "Open the editor with this product"
                          : isOpenHandEntryReason(errorCode)
                            ? "Type the listing in Generate"
                            : "Enter the details by hand"}
                    </Link>
                  )
                }
              />
            </div>
          ) : null}
        </section>
        {phase === "idle" && !posts ? children : null}
        {posts && firstReel && lockTeaser ? (
          <div className="mt-space-8 flex w-full flex-col gap-space-5 text-left [animation:home-reveal_240ms_ease-out]">
            <LabelCard sku="REEL 1">
              <p>{firstReel.hook}</p>
              <p className="mt-space-2">{firstReel.script}</p>
              <CopyButton text={[firstReel.hook, firstReel.script, firstReel.cta].join("\n")} />
            </LabelCard>
            <div className="relative overflow-hidden rounded-md">
              <div className="pointer-events-none select-none overflow-hidden blur-[3px] opacity-80">
                <GenerationCards posts={posts} skipFirstReel />
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-space-3 bg-paper/80">
                <Link
                  href={loginHref}
                  className="inline-flex w-fit shrink-0 items-center justify-center rounded-md border border-border-subtle bg-transparent px-space-4 py-space-2 text-body font-semibold text-ink"
                >
                  Log in to claim these posts
                </Link>
                <Link href={editorHref} className="text-small underline">
                  Open in the editor
                </Link>
              </div>
            </div>
          </div>
        ) : null}
        {posts && firstReel && !lockTeaser ? (
          <div className="mt-space-8 flex w-full flex-col gap-space-5 text-left [animation:home-reveal_240ms_ease-out]">
            <CopyToolbar posts={posts} />
            <GenerationCards posts={posts} />
            {generationId ? (
              <Link href={`/p/${generationId}`} className="text-small underline">
                Open the full page
              </Link>
            ) : null}
            {signedIn && generationId ? (
              <Link href="/history" className="text-small underline">
                View in history
              </Link>
            ) : null}
            <Link href={editorHref} className="text-small underline">
              Full editor
            </Link>
          </div>
        ) : null}
      </div>
    );
}
