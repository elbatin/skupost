"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LabelCard } from "@/components/ui/LabelCard";
import { GENERATE_MESSAGES, type GenerateErrorCode } from "@/lib/ai/types";
import type { GenerationOutput } from "@/lib/ai/schema";
import { CLAIM_STORAGE_KEY } from "@/lib/claim/storage";
import { EXTRACT_MESSAGES, type ExtractErrorCode, type ProductDraft } from "@/lib/extract/types";
import { GenerationCards } from "@/lib/generation-cards";
import { Card } from "@/components/ui/Card";
import { createClient } from "@/lib/supabase/client";

const HOW_IT_WORKS = [
  {
    title: "1. Paste a link",
    body: "Drop a public product page URL. Skupost reads the name, description, price, and brand.",
  },
  {
    title: "2. We generate 13 posts",
    body: "One run writes 3 Reels, 1 carousel, 5 Stories, 2 captions, and 2 ads. Text only.",
  },
  {
    title: "3. Copy or share",
    body: "Copy a card, or open the public page and send the link. Sign in to keep the run.",
  },
] as const;

export function HomeDemo() {
  const [signedIn, setSignedIn] = useState(false);
  const [link, setLink] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);

  useEffect(() => {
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
  }, []);

  async function onGenerate(event: FormEvent) {
    event.preventDefault();
    setWriting(true);
    setError(null);
    setErrorCode(null);
    setPosts(null);
    setGenerationId(null);
    try {
      const extractResponse = await fetch("/api/extract", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      if (extractResponse.status === 429) {
        setError(EXTRACT_MESSAGES.rate_limited);
        setErrorCode("rate_limited");
        return;
      }
      const extractPayload = (await extractResponse.json()) as {
        product?: ProductDraft;
        error?: { code: ExtractErrorCode; message: string };
      };
      if (!extractResponse.ok || !extractPayload.product) {
        setError(extractPayload.error?.message ?? EXTRACT_MESSAGES.fetch_failed);
        setErrorCode(extractPayload.error?.code ?? "fetch_failed");
        return;
      }

      const generateResponse = await fetch("/api/generate", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: extractPayload.product, tone: "direct" }),
      });
      const generatePayload = (await generateResponse.json()) as {
        posts?: GenerationOutput;
        generationId?: string | null;
        error?: { code: GenerateErrorCode; message: string };
      };
      if (!generateResponse.ok || !generatePayload.posts) {
        setError(generatePayload.error?.message ?? GENERATE_MESSAGES.provider_error);
        setErrorCode(generatePayload.error?.code ?? "provider_error");
        return;
      }

      const id = generatePayload.generationId ?? null;
      setPosts(generatePayload.posts);
      setGenerationId(id);
      if (id && !signedIn) {
        sessionStorage.setItem(CLAIM_STORAGE_KEY, id);
      }
    } catch {
      setError(EXTRACT_MESSAGES.fetch_failed);
      setErrorCode("fetch_failed");
    } finally {
      setWriting(false);
    }
  }

  const showSignupCta = errorCode === "demo_limit" || errorCode === "demo_unavailable";
  const firstReel = posts?.reels[0];
  const loginHref = generationId ? `/login?claim=${generationId}` : "/login";
  const lockTeaser = Boolean(posts && firstReel && !signedIn);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-space-8 text-center">
      <section className="flex min-h-[80vh] w-full flex-col items-center justify-center gap-space-5">
        <h1 className="font-heading text-[1.75rem] font-bold leading-tight sm:text-h1 md:text-display">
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
          Skupost reads a public product page and writes Reels, carousel slides,
          Stories, captions, and ads. No images or video — text only.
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
              placeholder="https://"
              required
            />
          </div>
          <Button type="submit" variant="primary" loading={writing}>
            Generate posts
          </Button>
        </form>
        {error ? (
          <div className="w-full text-left">
            <ErrorState
              body={error}
              action={
                showSignupCta ? (
                  <Link
                    href="/login"
                    className="inline-flex w-fit rounded-md border border-border-subtle px-space-4 py-space-2 text-body font-semibold"
                  >
                    Sign up
                  </Link>
                ) : (
                  <Link href="/generate" className="text-small underline">
                    Enter the details by hand
                  </Link>
                )
              }
            />
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="how-heading"
        className="flex w-full flex-col items-center gap-space-5"
      >
        <h2 id="how-heading" className="font-heading text-h2 font-semibold">
          How it works
        </h2>
        <div className="flex w-full flex-col gap-space-4 text-left">
          {HOW_IT_WORKS.map((step) => (
            <Card key={step.title}>
              <h3 className="font-heading text-h3 font-semibold">{step.title}</h3>
              <p className="mt-space-2 text-body">{step.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {posts && firstReel && !lockTeaser ? (
        <div className="flex w-full flex-col gap-space-5 text-left [animation:home-reveal_240ms_ease-out]">
          <GenerationCards posts={posts} />
          {generationId ? (
            <Link href={`/p/${generationId}`} className="text-small underline">
              Open the full page
            </Link>
          ) : null}
        </div>
      ) : null}

      {lockTeaser && firstReel ? (
        <div className="flex w-full flex-col gap-space-5 text-left [animation:home-reveal_240ms_ease-out]">
          <LabelCard sku="REEL 1">
            <p>{firstReel.hook}</p>
            <p className="mt-space-2">{firstReel.script}</p>
            <CopyButton text={[firstReel.hook, firstReel.script, firstReel.cta].join("\n")} />
          </LabelCard>
          <div className="relative overflow-hidden rounded-md">
            <div className="pointer-events-none select-none overflow-hidden blur-[3px] opacity-80">
              <GenerationCards posts={posts} skipFirstReel />
            </div>
            <div className="absolute inset-0 flex items-center justify-center bg-paper/80">
              <Link
                href={loginHref}
                className="inline-flex w-fit shrink-0 items-center justify-center rounded-md border border-border-subtle bg-transparent px-space-4 py-space-2 text-body font-semibold text-ink"
              >
                Sign up to see all 13 posts
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
