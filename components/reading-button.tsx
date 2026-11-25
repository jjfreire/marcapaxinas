"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { joinBook, leaveBook, peekBook, unpeekBook } from "@/app/[lang]/books/reading";

type Mode = "join" | "leave" | "peek" | "unpeek";

const actions = { join: joinBook, leave: leaveBook, peek: peekBook, unpeek: unpeekBook };

// The book page's reading choices: join, leave, see everything with
// spoilers, hide it again. Like ComposeForm, it calls router.refresh()
// after the action: the server's refresh() alone has left the client
// showing the old tree (see CLAUDE.md).
export function ReadingButton({ bookId, mode, label }: { bookId: string; mode: Mode; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const action = (formData: FormData) =>
    startTransition(async () => {
      await actions[mode](formData);
      router.refresh();
    });
  return (
    <form action={action}>
      <input type="hidden" name="bookId" value={bookId} />
      {mode === "join" ? (
        <Button type="submit" variant="stamp" size="lg" disabled={pending}>
          {label}
        </Button>
      ) : mode === "peek" ? (
        // Outline, not filled: seeing spoilers shouldn't be the loudest
        // control here; "join" (the stamp) is.
        <Button type="submit" variant="outline" disabled={pending}>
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
