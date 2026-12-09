"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";

import { Bare, Title } from "@/components/blocks";
import { useErrorCopy } from "@/components/error-copy";
import { Button, buttonVariants } from "@/components/ui/button";

// Something failed while rendering a page (decided 2026-12-09): the app's
// look, a way to try again and a way home, never the error itself (the
// server logs it; in production the browser only gets a digest).
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const copy = useErrorCopy();
  const { lang } = useParams<{ lang: string }>();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Bare>
      <Title>{copy.title}</Title>
      {/* Announced: focus may still be on whatever was tapped. */}
      <p role="alert" className="text-muted-foreground">
        {copy.body}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={() => retry()}>
          {copy.retry}
        </Button>
        <Link href={`/${lang}`} className={buttonVariants({ variant: "outline" })}>
          {copy.home}
        </Link>
      </div>
    </Bare>
  );
}
