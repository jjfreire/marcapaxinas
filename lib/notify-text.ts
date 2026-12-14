// A notification as one line of text in the reader's language, from its
// kind and parameters (titles, names, months, dates: never content). The
// bell and push use the same words.

import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { formatDeadline, formatMeeting, formatMonthInText } from "@/lib/format";
import { shownName } from "@/lib/names";

import type { notificationKinds } from "@/db/schema";

export type Kind = (typeof notificationKinds)[number];
export type Params = Record<string, string | number | null | undefined>;

// What a member can turn off (Me, "What we tell you"), in the order shown:
// one column each in `notification_prefs`, one checkbox, one label.
export const notifyCategories = ["news", "replies", "votes", "books", "meetups", "reminders"] as const;
export type Category = (typeof notifyCategories)[number];
export type Prefs = Record<Category, boolean>;

export function notificationText(
  dict: Dictionary,
  locale: Locale,
  kind: Kind,
  params: Params,
  count: number,
): string {
  const n = dict.notify;
  const str = (key: string) => String(params[key] ?? "");
  const month = () => (params.month ? formatMonthInText(locale, str("month")) : "");
  const until = () => (params.until ? formatDeadline(locale, new Date(str("until")), str("zone") || "UTC") : "");
  const title = str("title");
  switch (kind) {
    case "bookNews":
      return fmt(count === 1 ? n.bookNews.one : n.bookNews.other, { title, count });
    case "reply":
      return fmt(n.reply, { name: shownName(str("name"), dict.common.formerMember), title });
    case "voteOpened":
      return fmt(n.voteOpened, { month: month(), date: until() });
    case "votingStarted":
      return fmt(params.runoff ? n.runoffStarted : n.votingStarted, { month: month(), date: until() });
    case "voteResults":
      return fmt(n.voteResults, { month: month() });
    case "winnerConfirmed":
      return fmt(n.winnerConfirmed, { title, month: month() });
    case "bookAdded":
      return fmt(n.bookAdded, { title, month: month() });
    case "meetupChanged": {
      if (!params.at) return fmt(n.meetupRemoved, { title });
      const date = formatMeeting(locale, str("at"));
      return params.place
        ? fmt(n.meetupChangedPlace, { title, date, place: str("place") })
        : fmt(n.meetupChanged, { title, date });
    }
    case "meetupToday": {
      const time = str("at").slice(11, 16);
      return params.place
        ? fmt(n.meetupTodayPlace, { title, time, place: str("place") })
        : fmt(n.meetupToday, { title, time });
    }
    case "suggestTomorrow":
      return fmt(n.suggestTomorrow, { month: month() });
    case "voteTomorrow":
      return fmt(n.voteTomorrow, { month: month() });
    case "progressStale":
      return fmt(n.progressStale, { title });
    case "clubQuiet":
      return fmt(n.clubQuiet, { title });
    case "ratingsRevealed":
      return fmt(n.ratingsRevealed, { title });
    case "rateFinished":
      return fmt(n.rateFinished, { title });
    case "rateTomorrow":
      return fmt(n.rateTomorrow, { title });
  }
}
