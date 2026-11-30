"use client";

import { useState, useTransition } from "react";

import { CopyField } from "@/components/copy-field";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";

import { createLoginLink } from "./actions";

export function DeviceLink({ dict, locale }: { dict: Dictionary["me"]; locale: Locale }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const generate = () =>
    startTransition(async () => {
      const link = await createLoginLink(locale);
      if (link) {
        setUrl(new URL(link.path, window.location.origin).toString());
      }
    });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{dict.devicesHelp}</p>
      {url && <CopyField key={url} value={url} label={dict.devices} copy={dict.copy} copied={dict.copied} />}
      <Button type="button" onClick={generate} disabled={pending}>
        {dict.generate}
      </Button>
    </div>
  );
}
