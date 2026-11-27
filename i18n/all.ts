// Every dictionary, with no dependency on the current route: for work
// outside a page (a push to a member, in their own language).
import type { Locale } from "./config";
import { en } from "./dictionaries/en";
import { es, type Dictionary } from "./dictionaries/es";
import { gl } from "./dictionaries/gl";

export const dictionaries: Record<Locale, Dictionary> = { gl, es, en };

export function dictionaryFor(locale: Locale): Dictionary {
  return dictionaries[locale];
}
