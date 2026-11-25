"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";

import { createLoginLink } from "./actions";

export function DeviceLink({ dict, locale }: { dict: Dictionary["me"]; locale: Locale }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const generate = () =>
    startTransition(async () => {
      const link = await createLoginLink(locale);
      if (link) {
        setUrl(new URL(link.path, window.location.origin).toString());
        setCopied(false);
      }
    });

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{dict.devicesHelp}</p>
      {url && (
        <div className="flex gap-2">
          <Input readOnly value={url} aria-label={dict.devices} onFocus={(e) => e.target.select()} />
          <Button type="button" variant="outline" onClick={copy}>
            {copied ? dict.copied : dict.copy}
          </Button>
        </div>
      )}
      <Button type="button" onClick={generate} disabled={pending}>
        {dict.generate}
      </Button>
    </div>
  );
}
