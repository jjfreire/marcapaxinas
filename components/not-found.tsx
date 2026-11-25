import Link from "next/link";

import { Title } from "@/components/blocks";
import { Bare } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { en } from "@/i18n/dictionaries/en";
import { es } from "@/i18n/dictionaries/es";
import { gl } from "@/i18n/dictionaries/gl";

// The 404, in the app's look, with a way back home. Takes the locale as a
// prop because the global 404 renders outside `[lang]` (no root params).
export function NotFoundView({ locale }: { locale: Locale }) {
  const dict = { gl, es, en }[locale].notFound;
  return (
    <Bare>
      <Title>{dict.title}</Title>
      <p className="text-muted-foreground">{dict.body}</p>
      <Link href={`/${locale}`} className={buttonVariants({ className: "self-start" })}>
        {dict.home}
      </Link>
    </Bare>
  );
}
