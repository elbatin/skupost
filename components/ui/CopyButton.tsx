"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

type CopyButtonProps = {
  text: string;
  idleLabel?: string;
  doneLabel?: string;
};

export function CopyButton({
  text,
  idleLabel = "Copy",
  doneLabel = "Copied",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button variant="secondary" onClick={copy}>
      <span aria-live="polite">{copied ? doneLabel : idleLabel}</span>
    </Button>
  );
}
