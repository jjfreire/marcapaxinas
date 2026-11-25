"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { joinBook, leaveBook } from "@/app/[lang]/books/reading";

// "Apúntome" / "Deixar de lelo" on a book's page. Like ComposeForm, it calls
// router.refresh() after the action: the server's refresh() alone has left
// the client showing the old tree (see CLAUDE.md).
export function ReadingButton({
  bookId,
  mode,
  label,
}: {
  bookId: string;
  mode: "join" | "leave";
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const action = (formData: FormData) =>
    startTransition(async () => {
      await (mode === "join" ? joinBook : leaveBook)(formData);
      router.refresh();
    });
  return (
    <form action={action}>
      <input type="hidden" name="bookId" value={bookId} />
      {mode === "join" ? (
        <Button type="submit" variant="stamp" size="lg" disabled={pending}>
          {label}
        </Button>
      ) : (
        <Button
          type="submit"
          variant="link"
          className="px-0 font-mono text-sm text-muted-foreground"
          disabled={pending}
        >
          {label}
        </Button>
      )}
    </form>
  );
}
