"use client";

import { useSyncExternalStore } from "react";

import { CopyField } from "@/components/copy-field";
import { Button } from "@/components/ui/button";

type Copy = { inviteLink: string; copy: string; copied: string; share: string };

// The invite link (admins only: the page renders this only for them), to
// copy or hand to the phone's share sheet. "Share" only shows where the
// browser has navigator.share; the server render never has it.
export function InviteLink({ url, clubName, copy }: { url: string; clubName: string; copy: Copy }) {
  const canShare = useSyncExternalStore(
    noop,
    () => typeof navigator.share === "function",
    () => false,
  );
  const share = async () => {
    try {
      await navigator.share({ title: clubName, url });
    } catch {
      // Closing the share sheet rejects too: nothing to say.
    }
  };
  return (
    <CopyField value={url} label={copy.inviteLink} copy={copy.copy} copied={copy.copied}>
      {canShare && (
        <Button type="button" variant="outline" onClick={share}>
          {copy.share}
        </Button>
      )}
    </CopyField>
  );
}

const noop = () => () => {};
