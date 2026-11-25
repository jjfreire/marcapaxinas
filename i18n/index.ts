import { notFound } from "next/navigation";
import { lang } from "next/root-params";

import { isLocale, type Locale } from "./config";
import { en } from "./dictionaries/en";
import { es, type Dictionary } from "./dictionaries/es";
import { gl } from "./dictionaries/gl";

const dictionaries: Record<Locale, Dictionary> = { gl, es, en };

// The locale of the current route (`/gl/...`, `/es/...`, `/en/...`).
// Server Components only: Server Actions receive it as a form field.
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!isLocale(value)) notFound();
  return value;
}

export async function getDictionary(): Promise<Dictionary> {
  return dictionaries[await getLocale()];
}

export type { Dictionary, Locale };
