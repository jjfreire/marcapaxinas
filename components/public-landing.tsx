import Link from "next/link";

import { Title } from "@/components/blocks";
import { AheadMarker } from "@/components/discussion";
import { SourceLink } from "@/components/source-link";
import { Timeline } from "@/components/timeline";
import { fmt, type Locale, localeNames, locales } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";

// The public front door only uses invented names and progress. It never asks
// the database for club activity.
export function PublicLanding({ dict, locale }: { dict: Dictionary; locale: Locale }) {
  const copy = dict.landing;

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-8 px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:pt-[calc(env(safe-area-inset-top,0px)+2rem)] sm:pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-serif text-xl font-bold">marcapaxinas</p>
        <nav aria-label={dict.me.language} className="flex items-center gap-1">
          {locales.map((code) => {
            const active = code === locale;
            return (
              <Link
                key={code}
                href={`/${code}`}
                lang={code}
                hrefLang={code}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "inline-flex min-h-11 items-center rounded-md border-[1.5px] border-foreground bg-card px-2.5 text-sm font-bold text-foreground"
                    : "inline-flex min-h-11 items-center rounded-md px-2.5 text-sm text-muted-foreground hover:text-foreground"
                }
              >
                {localeNames[code]}
              </Link>
            );
          })}
        </nav>
      </header>

      <section className="flex flex-col gap-3">
        <Title>{copy.title}</Title>
        <p className="leading-relaxed text-muted-foreground">{copy.intro}</p>
      </section>

      <ReadingDemo copy={copy} dict={dict} />

      <section aria-labelledby="steps-title" className="flex flex-col gap-3">
        <h2 id="steps-title" className="border-b border-foreground pb-1.5 font-serif text-lg leading-tight font-bold">
          {copy.stepsTitle}
        </h2>
        <ol className="border-b border-rule">
          {copy.steps.map((step, index) => (
            <li
              key={step.title}
              className="grid grid-cols-[1.5rem_1fr] gap-3 border-b border-rule py-3.5 last:border-b-0"
            >
              <span className="font-bold text-muted-foreground" aria-hidden>
                {index + 1}
              </span>
              <div>
                <h3 className="font-medium">{step.title}</h3>
                <p className="mt-1 text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <aside aria-labelledby="spoilers-title" className="flex flex-col gap-2">
        <h2 id="spoilers-title" className="border-b border-foreground pb-1.5 font-serif text-lg leading-tight font-bold">
          {copy.spoilersTitle}
        </h2>
        <p className="leading-relaxed text-muted-foreground">{copy.spoilersBody}</p>
      </aside>

      <footer className="border-t border-rule pt-4 text-sm text-muted-foreground">
        <p>{copy.privateBody}</p>
        <p className="mt-2">{copy.madeFor}</p>
        <SourceLink copy={dict.source} className="mt-1" />
      </footer>
    </main>
  );
}

function ReadingDemo({ copy, dict }: { copy: Dictionary["landing"]; dict: Dictionary }) {
  return (
    <figure aria-labelledby="demo-title" className="flex flex-col gap-3">
      <figcaption>
        <h2 id="demo-title" className="border-b border-foreground pb-1.5 font-serif text-lg leading-tight font-bold">
          {copy.demoTitle}
        </h2>
      </figcaption>

      <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-[0_3px_0_-1px_var(--card),0_3px_0_0_var(--border),0_6px_0_-1px_var(--card),0_6px_0_0_var(--border)]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule pb-2 text-sm">
          <span className="font-bold text-stamp">{copy.youProgress}</span>
          <span className="text-muted-foreground">{copy.friendProgress}</span>
        </div>

        <Timeline
          unit="chapter"
          length={20}
          readers={[
            { id: "you", name: "", position: 12 },
            { id: "uxia", name: "Uxía", position: 17 },
          ]}
          me="you"
          dict={dict}
          ariaLabel={fmt(dict.home.timelineLabel, { list: `${copy.youProgress}; ${copy.friendProgress}` })}
        />

        <ul className="border-t border-rule text-sm">
          {copy.demoItems.map((item) => (
            <li key={item} className="border-b border-rule py-2 font-medium">
              {item}
            </li>
          ))}
        </ul>

        <AheadMarker>{copy.waiting}</AheadMarker>
      </div>
    </figure>
  );
}
