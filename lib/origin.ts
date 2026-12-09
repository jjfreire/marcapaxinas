import "server-only";

import { headers } from "next/headers";

// The origin this request came in on ("https://club.example"), as the
// proxy in front tells it (the first `x-forwarded-host` and
// `x-forwarded-proto`), or null when the host doesn't look like one.
// Without a proto header, TLS is assumed (a proxy in front) except on
// this machine. No config: the invite link and the push keys' contact
// follow wherever the app is reached.
export async function requestOrigin(): Promise<string | null> {
  const h = await headers();
  const first = (name: string) => h.get(name)?.split(",")[0].trim() || null;
  const host = first("x-forwarded-host") ?? h.get("host");
  if (!host || !/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return null;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = first("x-forwarded-proto") ?? (local ? "http" : "https");
  if (!/^https?$/.test(proto)) return null;
  return `${proto}://${host}`;
}
