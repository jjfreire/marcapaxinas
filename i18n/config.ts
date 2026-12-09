// Shared by the proxy, server code and client components: no server-only
// imports here.

export const locales = ["gl", "es", "en"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

// Remembers the language on this device, so the proxy can send `/` to it.
export const LOCALE_COOKIE = "mp_locale";

export const localeNames: Record<Locale, string> = {
  gl: "Galego",
  es: "Español",
  en: "English",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

// Picks the first supported language from an Accept-Language header,
// ignoring regions ("es-ES" -> "es") and honouring q-values.
export function negotiateLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { lang: tag.split("-")[0].toLowerCase(), q: q ? Number(q.split("=")[1]) : 1 };
    })
    .filter((entry) => entry.q > 0)
    .sort((a, b) => b.q - a.q);
  return ranked.find((entry) => isLocale(entry.lang))?.lang as Locale ?? defaultLocale;
}

// The keys of a dictionary section a Client Component uses, so only those
// travel to the browser. The component's prop type names them
// (`Pick<Dictionary["votes"], ...>`), so a missing one fails to compile.
export function pick<T extends object, K extends keyof T>(section: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((k) => [k, section[k]])) as Pick<T, K>;
}

// The message for a form's error: its action lists the codes it returns
// (`FormState<E>`, lib/forms.ts) and the form gives one for each, so a
// missing one fails to compile.
export function messageFor<E extends string>(error: E | undefined, messages: Record<E, string>): string | undefined {
  return error === undefined ? undefined : messages[error];
}

// Replaces {name} placeholders.
export function fmt(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
