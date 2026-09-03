"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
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

type HomeDemoProps = {
  signedIn: boolean;
};

export function HomeDemo({ signedIn }: HomeDemoProps) {
  const [link, setLink] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [posts, setPosts] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<string | null>(null);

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

  return (
    <div className="flex flex-col gap-space-8">
      <section className="flex flex-col gap-space-5">
        <h1 className="font-heading text-display font-bold">
          Paste a product link. Get a week of posts.
        </h1>
        <p className="max-w-measure text-body">
          Skupost reads a public product page and writes Reels, carousel slides,
          Stories, captions, and ads. No images or video — text only.
        </p>
        <form onSubmit={onGenerate} className="flex max-w-xl flex-col items-start gap-space-4">
          <Input
            id="product-link"
            label="Product link"
            variant="url"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="https://"
            required
          />
          <Button type="submit" variant="primary" loading={writing}>
            Generate posts
          </Button>
        </form>
        {error ? (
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
        ) : null}
      </section>

      {posts && firstReel ? (
        signedIn ? (
          <div className="flex flex-col gap-space-4 [animation:home-reveal_240ms_ease-out]">
            <GenerationCards posts={posts} />
            {generationId ? (
              <Link href={`/p/${generationId}`} className="text-small underline">
                Open the full page
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-space-4 [animation:home-reveal_240ms_ease-out]">
            <LabelCard sku="REEL 1">
              <p>{firstReel.hook}</p>
              <p className="mt-space-2">{firstReel.script}</p>
              <CopyButton text={[firstReel.hook, firstReel.script, firstReel.cta].join("\n")} />
            </LabelCard>
            <div className="relative">
              <div className="pointer-events-none max-h-80 overflow-hidden blur-sm opacity-40">
                <GenerationCards posts={posts} skipFirstReel />
              </div>
              <div className="absolute inset-0 flex items-end justify-center bg-paper/70 pb-space-6">
                <Link
                  href={loginHref}
                  className="inline-flex w-fit rounded-md border border-border-subtle bg-paper px-space-4 py-space-2 text-body font-semibold"
                >
                  Sign up to see all 13 posts
                </Link>
              </div>
            </div>
          </div>
        )
      ) : null}

      <section className="flex flex-col gap-space-3">
        <p className="text-body">
          Starter is $29 for 30 generations each period. Pro is $79 for 150
          generations each period.
        </p>
        <Link href="/pricing" className="text-small underline">
          See full pricing
        </Link>
      </section>
    </div>
  );
}
