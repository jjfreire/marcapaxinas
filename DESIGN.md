---
name: marcapaxinas
description: Spoiler-free book club app, drawn as a library checkout card.
colors:
  paper: "#F3EEE3"
  card: "#FBF8F1"
  ink: "#1E2B3A"
  muted: "#5B6470"
  card-edge: "#C9BFA8"
  rule: "#A9BCCB"
  stamp: "#B23A2A"
  hatch: "#E2D9C6"
  night-paper: "#14181F"
  night-card: "#1B2029"
  night-ink: "#ECE6D8"
  night-muted: "#A3A9B2"
  night-rule: "#4A5866"
  night-stamp: "#E8806E"
  cloth-granate: "#6B2B2E"
  cloth-botella: "#2E4A3B"
  cloth-marino: "#25354F"
  cloth-tabaco: "#5B3F2C"
  cloth-pizarra: "#46505C"
  cloth-ocre: "#AD7E2E"
  cloth-papel: "#FBF8F1"
typography:
  title:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
  page-title:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.15
  section-title:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  author:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.1em"
  typed:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  card: "4px"
  control: "4px"
  tab: "6px"
  seal: "9999px"
spacing:
  gutter: "16px"
  card: "16px"
  stack: "20px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "44px"
    padding: "0 16px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "44px"
  button-stamp:
    backgroundColor: "transparent"
    textColor: "{colors.stamp}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 20px"
  book-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  seal:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.seal}"
    size: "30px"
  seal-mine:
    backgroundColor: "{colors.stamp}"
    textColor: "{colors.card}"
    rounded: "{rounded.seal}"
    size: "30px"
---

# marcapaxinas design

Picked on 2026-11-25 from three directions and two mixes ("Mestura 1"). The canvas with all of them is the maintainer's private artifact "marcapaxinas: direcciones".

## Overview

Every book is a **library checkout card**: paper ground, ink-blue type, ruled lines, and a red rubber stamp for the things that are yours or need doing. One typeface, Literata, for everything: titles and reading text in its normal and italic, and what would be typed or stamped on a card (labels, dates, positions, meetup details) in its bold uppercase with wide tracking. (Until 2026-11-25 those were Courier Prime; the maintainer found the typewriter face didn't sit with the rest.) The personality comes from the stamps, not from decoration: a few elements are slightly rotated, as if stamped by hand, and everything else stays straight and calm.

Words for how it should feel: bookish, warm, hand-stamped, calm. Not nostalgic kitsch: no textures, no fake paper grain, no torn edges.

## Colors

- `paper` is the page ground; `card` is the checkout card and any surface you read on (the notes feed sits on `card`).
- `ink` is all primary text, control borders, the primary button and the bottom-nav rule.
- `muted` is secondary text: who and when, counts, hints. 5.2:1 on `paper`.
- `stamp` is the only accent: your own position, the active tab in the bottom nav, "Apúntome", the "not there yet" marker, the rule under a card's title, the state kicker of a vote, the "new" marks (they are for you: never on your own writing), the bell's unread dot. Never a second accent colour. 5.1:1 on `paper`; `card` text on `stamp` is 5.6:1.
- `rule` is for ruled lines and separators only (decorative, 1px); never for text or control borders, which use `ink`.
- `card-edge` draws the edge of a card and the stacked-cards shadow.
- `hatch` with `card` makes the diagonal hatching for "not read yet".
- Dark theme ("night library", follows the system): the same roles with the `night-*` tokens. `night-ink` on `night-paper` is 14.3:1, `night-muted` 7.5:1, `night-stamp` 6.6:1; text on a `night-stamp` fill is `night-paper`. Compose it from these roles, don't invert.
- **Binding cloths** (2026-12-02, palette "A · Biblioteca"): `cloth-granate`, `cloth-botella`, `cloth-marino`, `cloth-tabaco`, `cloth-pizarra`, `cloth-ocre`, `cloth-papel`, each with its `-foreground` (light title text on the five dark cloths, ink on `ocre` and `papel`; at night the cloths lift a little and `papel` turns `#2A303B`). Title text on them is at least 4.9:1 by day and 5.3:1 at night (`ocre` is `#AD7E2E` with dark ink `#14181F` by day: the mockup's `#A87A2C` with ink was 3.8:1). They are the one exception to "one accent", and a narrow one: a cloth marks **a book's identity** and nothing else, on its spine, as a small tab over the title of its shelf card, and as a thin edge beside the title of its page's header. Never on actions, states, links or anything that is yours; that stays `stamp`. Flat: no gradients or textures. Each book's cloth is stored, picked when it's created (different from the two books before it and the one after it), and never changes.
- `destructive` stays a separate token for errors only (the stamp red is not an error colour).

## Typography

- Literata for book titles, headings, note bodies and buttons. Authors in italic.
- Three clear steps on a page: the page title (2rem: the month on home, "Libros", a book's title on its page), a book's title on a card (1.5rem), and a section heading (1.125rem, with its rule and count).
- Labels in Literata bold, uppercase, wide tracking (`tracking-widest`), 12px; positions ("cap. 9"), dates and the meetup line in Literata at 14px. At least 12px, always.
- Inputs and selects use 16px Literata (iOS zooms into smaller text).
- Literata everywhere; no second typeface.

## Layout

- One column, 16px side gutter, 20px between blocks. Mobile first; on wide screens the column caps at about 40rem and centres.
- A page title sits on a 2px `ink` rule (the month on home, "Libros", "Club").
- Bottom navigation with four entries (Home / Books / Club / Me): uppercase tracked labels, a 2px `ink` rule on top, the current one in `stamp` with a 3px top bar. Each target at least 56px tall.
- Lists are ruled lines (1px `rule`), not stacks of cards. Cards are only for books.

## Elevation & Depth

No blur shadows. A book card has a 1px `card-edge` border and a stacked-cards edge under it (two offset 1px lines), as if several cards were in the drawer. Nothing else is raised.

## Shapes

Square-ish: 4px corners on cards and controls, 6px on the top corners of section tabs (like the tabs of a card-index divider). Round only for seals. Dashed borders mean "stamp" or "not yet" (Apúntome, the ahead marker).

## Components

- **New marks**: what others wrote since your last visit to a book's tab. A "Novedad" kicker in `stamp` at the end of the byline (and on the index or list row that holds it); an 8px `stamp` dot on a book tab with news, named for screen readers ("Notas (con novedades)"); "3 novedades" in bold `stamp` on the book's home card, the only count. Never on your own writing, never for anything past your progress.
- **Two-step actions** (`components/confirm.tsx`, 2026-12-09): anything that can't be undone asks once more, inline, never with a browser dialog. The trigger opens a dashed box (2px, fading in with a 4px slide over 150ms, none with reduced motion) that says what happens, with the real button ("Yes, …", a solid fill, unlike the trigger) and "Cancel" beside it. Two tones. **Danger**, for what deletes or removes (log out, leave the club, cancel a vote, remove a member, delete a book, a character, a note or quote, withdraw a suggestion): the trigger in `destructive` red (a soft red button; red text for the ones under every item of a list, like each note's "Borrar" or each suggestion's "Retirar"), a `destructive` box and a solid `destructive` button; never `stamp`. **Neutral**, for what can't be taken back but destroys nothing (ending a vote's phase early, revealing or hiding a book's ratings, giving up your own admin role): an outline trigger, a `muted` box and the `primary` button. The big ones (log out, leave the club, cancel a vote) go last on their screen under their own heading, with the line saying what happens under it instead of in the box. A vote's admin actions are in plain sight at the end of its page under "Administrar la votación", not behind a disclosure. What can be undone at once (leaving a book, another member's admin role, a push device) takes one tap.
- **Checkboxes**: the native box at 20px with `accent-color: stamp` and a visible focus ring, inside a label row at least 44px tall (the whole row is the target).
- **Bell** (header, left of the avatar): a 44px round button with a bell icon in `ink`; a 10px `stamp` dot with a `paper` ring while something is unread, never a number. It opens a panel under the header (Base UI Popover from coss ui): `card` with a 1.5px `ink` border, no shadow, a serif title on an `ink` rule, then the notifications as ruled lines (unread ones bold, with a screen-reader-only "unread" after the text), each with its day under it in `muted`, and a 44px muted underlined "Close notifications" link at the end. It enters with a short scale, fade and 4px slide from the bell, off with reduced motion. Opening it marks read everything it showed.
- **Unlock notice** (after saving progress forward): a `card` with a 1.5px `ink` border and no shadow, fixed at the bottom of the column, just above the bottom navigation (and the iOS safe area). Compact: the sentence in body text ("Has desbloqueado 4 notas y 1 cita en los caps. 3–5"), then one row with a bold underlined 44px link to the tab that holds the most ("Ver notas →") and a 44px close button with an `ink` ×, both with the focus ring. No `stamp`: it's information, not something to do. While it shows, `<main>` reserves room for it at the bottom and the form that saved is scrolled clear of it, so it never covers what you just used. Only the sentence is announced (a polite status region; the link and close stay out of it). It leaves after 8 seconds (waiting while hovered or focused), or when you leave the page; saved or used from the keyboard, it stays until closed. It enters with a short fade and 8px rise, none with reduced motion. Never more than counts and positions.
- **Source code link** (foot of Me and of the public landing, 2026-12-02): after a 1px `rule` line, 14px `muted` text; on Me "marcapaxinas 0.1.0" and "Software libre (AGPL)" as two spans with spacing, then on its own line a `muted` underlined 44px "Código fuente" link (a plain external `<a>`, no arrow). Quiet on purpose: it is there for whoever looks for it.
- **Club screen**: the "Club" title, then one `muted` line with how many members and since when. The running vote's block (as on home), then sections headed like the Books screen's (a tracked label and a 1px `rule` filling the row): "Este mes: noviembre de 2026" (the month only here, not beside the title), one flat block per book (serif title linking to the book, author in italic, the progress timeline, ruled underneath) and one `muted` line naming who reads none of them; "Miembros", ruled 56px rows with a 40px seal (the avatar, or the initial in bold without one), the name in semibold and the marks "TÚ" and "ADMIN" as 12px bold uppercase tags with a 1px `ink` border (readable, not `muted`), you first, no buttons; past 10 members only the first 8 show and the rest wait behind a 44px "Ver los N miembros" row (a native disclosure whose → turns down when open); "Votaciones pasadas", ruled 44px rows (month in semibold, the winner in italic or "sin libro" in `muted`, → at the end) linking to each vote. Admins also get "Invitar" (the link in a read-only input, "Copiar" and, where the phone offers it, "Compartir", then a `muted` line saying anyone with it can join) and "Administrar": equal ruled 44px rows with → (open a vote, only while none is running: the vote block above links to that one; manage members; settings). Member management is its own page: a back link, the title, and each member's row with its buttons side by side under it ("Quitar del club" in red; an open confirmation takes the whole row).
- **Vote block** (home and Club): flat on the paper, not a card (cards are only for books). A 2px `ink` rule on top, the state kicker in `stamp` (suggestions open / voting open / results), the title at section size in serif, one line with the deadline, and an outline link to the vote.
- **Stamps** (a vote's page while voting, 2026-12-13): under each book's byline (not on your own suggestion), a row with "OS TEUS SELOS" in the bold uppercase tracked label style and the seals worth 3, 2 and 1 (only as many as the vote has), 44px circles with the number in bold `stamp`, a 2px dashed `stamp` border while free (round only for seals, dashed for "stamp"); put down, a solid `stamp` fill with `stamp-foreground` text, tilted 6° (none with reduced motion). Tapping a seal that's on takes it off (Space from the keyboard). The radio behind each seal is named "Selo de 3 puntos para «…»", with a screen-reader hint that arrows move a stamp and Space takes it off. The button shows only while there's something to save: "Votar" before your first vote, then nothing until your stamps differ from the saved ones ("Gardar os cambios"), gone again if you put them back; over it, while it shows, a muted line if some are unplaced ("Quédache 1 selo sen poñer"). No error until you press it with none.
- **A tie** (a closed vote, 2026-12-13): when the tiebreaks leave more than one book, each of them gets "Escoller este libro" for admins, and under the list (after the `muted` line about the others) an outline "Facer unha segunda volta": a neutral two-step whose box says what happens and holds the voting deadline (the date field, the day in words, the club's zone). A first round handed on says so in its note and links to the second with an outline "Ir á segunda volta", without the admin's buttons or "Administrar a votación"; the second round is titled "Segunda volta para …" and links back with "Ver a primeira volta", a `muted` underlined link 44px tall under its status lines. A tie in the second round only gets "Escoller este libro" ("Empate outra vez: …"), never a third round.
- **Book card**: label row (`label`: card number and who picked it), title, author in italic, then a 2px `stamp` rule. Below: the progress timeline, the meetup line in `typed`, my progress control and the link to the discussion. The control asks for the last part finished, not where the bookmark is: "¿Qué capítulo terminaste?" with "Ninguno todavía", "Cap. 1"… "Cap. 12 (el último: libro terminado)" and the hint "Si tu marcapáginas está al inicio del cap. 6, elige el 5." under it; page and percent books ask "¿Hasta qué página has leído?" / "¿Qué porcentaje llevas leído?" (2026-12-02).
- **Progress timeline**: a 1.5px `ink` line with a tick per chapter (ticks at 45% opacity; for long books, ticks every 5 or 10), "cap. 1" and the last chapter at the ends in `typed`. Each reader is an upright seal on the line at their position: initial in bold. Mine is a filled `stamp` seal reading "TI"/"TÚ"/"YOU"; someone who finished is outlined in `stamp`; someone who hasn't started is `muted` at the start. Up to 3 readers at the same position stack vertically; 4 or more collapse into one base seal plus a `+N` seal (pill-shaped for two digits) above it, while reserving a lane for close neighbouring positions. Tapping the timeline or its toggle opens an inline list of all readers with their avatars grouped by position ("HASTA CAP. 5"). The whole timeline has an `aria-label` that reads every position as read through ("Hasta dónde ha leído cada lector: Uxía, leído hasta el cap. 4; …").
- **Seal**: 30px circle (or 30px-tall pill for two-digit `+N`), 1.5px border in its ink colour, bold initial or count. Overlapping seals (a book's readers) overlap by 6px.
- **Stamp text**: a position or state shown as stamped (e.g. "HASTA CAP. 9", "TERMINADO"): bold uppercase, 1.5px border in `stamp`, rotated about -3°. A reader's progress always reads as read through, never as "reading now": "HASTA CAP. 9" / "ATA CAP. 9" / "THROUGH CH. 9" (en percent: "40% READ") (the book page says it in a sentence with only the position stamped: "Has leído hasta el [CAP. 9]", "Has leído el [40 %]"); where content is anchored keeps the bare position ("CAP. 5" on a feed heading or the notes index).
- **Apúntome**: `button-stamp`, 2px dashed `stamp` border, bold uppercase.
- **A book you don't read** (2026-12-15): under the title block, full width and flat (not a card): "Non estás a ler este libro" as a serif heading, the line on what joining shows, "Apúntome" as the only loud control, then who reads it under a section label ("3 LECTORES", or "AÍNDA NINGUÉN O LE") with the club's progress timeline (progress, not content), and last "Ver todo, con spoilers" as a quiet `muted` link whose dashed box asks first.
- **Section tabs** (Notes / Characters / Quotes, and the club's / mine on Books): card-index tabs. The current one is `card` with an `ink` border and no bottom border, and only it drops 1.5px over the `ink` line below to hide it, like an open card; the others have a `card-edge` border and `muted` text and stop above the line, so their edges never cross it.
- **Back**: one way back on every screen below a section (a book's tabs, new or edited book, new vote, a vote, club settings, manage members): "←" in a 44px square, pulled left to line up with the text, named for screen readers by where it goes ("Volver al club"). It sits left of the page title, aligned with its first line; on a book too (the lines under the title start where it does). It is hierarchical ("up"), never history: the same target every time for the same screen, so on every page of a book, a chapter's or a character's too, it goes to Books (2026-11-30). Browser and system back stay history. Never a text link or a button. Always in reach (2026-12-13): once the title has scrolled away, a compact bar slides down at the top (fixed over the column, under the status bar, a 1.5px `ink` rule under it) with the "←" and the title in one line of bold serif, truncated, and on a vote while voting "Votaron 3 de 7" in `muted` on the right; on a book's pages the "←" slides in left of the tabs instead, which already stick there. Hidden (invisible and inert) while the title shows; 150ms, none with reduced motion.
- **Crumb** (a book's level-3 pages: a chapter's notes, a character): one level of breadcrumb, under the tabs, in the section heading's style (14px bold uppercase, wide tracking, a 1px `rule` filling the row). The tab's name is a `muted` underlined link up to its index, at least 44px tall with the browser's focus ring, then a `muted` "›"; on a chapter the chapter follows as the heading ("NOTAS › CAP. 5"), on a character the crumb stands alone right above the name ("PERSONAJES ›"). A `nav` named "Dónde estás" (the nav and its list say where you are; no `aria-current` on the heading); the tab above is marked as an ancestor (`aria-current="true"`) and looks like the open tab.
- **Previous / next** (the way sideways): two 14px links under the heading in two equal columns, "← Anterior: cap. 4" on the left and "Siguiente: cap. 6 →" right-aligned on the right, each at least 44px tall and wrapping within its half (long character names), ruled below it (and again at the end of a long feed, ruled above). Chapters with notes go by position, characters in the list's order; only what the viewer has reached, so nothing hidden is hinted at. Always visible links, never swipe gestures.
- **Arrival** (after posting a note, or from a reply notification): the page opens on the note, focused, which takes a `muted` ground for about 2.5 seconds and fades back (no fade with reduced motion), then loses the focus ring. It is named by its byline; after posting, a polite status says "Nota publicada" (not when arriving from a notification). No `stamp`, no movement. The `?note=` leaves the URL once it's focused, so going back doesn't flash it again.
- **Meetup line** (a book's home card, and under the author on the book's page): "Quedada: viernes, 29 de enero, 20:00 en Café Moderno" in 14px body text, no accent; with its year when it isn't this year's; once past it stays as a record, in `muted`. Nothing without a meetup.
- **Shelf / spines** (Books, M6; bound spines 2026-12-02): what was read is a bookshelf, one shelf per year (a small tracked year label, then the spines standing on an 8px `ink` plank), newest first; what's current or upcoming stays a ruled list. Each spine is drawn as a bound book, never a cover, and stays flat (no gradients, textures or shadows): a button 192–216px tall (the height varies a little per book, stable), 44–76px thick from the book's length, with a 1.5px border and no bottom edge, in the book's binding cloth (by day the border is `ink`; at night it's the cloth's text colour at 50%, so dark cloths and `papel` stand apart from the night ground). From the top: an 18px strip for the library sticker ("tejuelo"), kept even without a rating so the bands line up along the shelf; a band (a 1.5px rule and a 1px rule 2px above it, in the spine's text colour, like a cloth binding's raised bands); the title vertical in bold Literata 14px (12px when over 24 characters), wrapping to at most two columns and only then cut with an ellipsis; the author whole, as entered, in 12px italic, one column at the foot, only when it fits whole in the room the title leaves (never cut: otherwise it's left out, and the card shows it; the column wraps, so an author that doesn't fit moves out of the clipped spine, with no script and no layout jump); the mirrored band; and the library label: a `card` box with a 1px `stamp` border and the short month in bold uppercase `stamp` (the one accent; the year under it when it isn't the shelf's), with normal tracking and the full width on spines under 52px so every locale's four-letter months ("SEPT", "MAIO", "XUÑO") fit at 12px. A revealed club rating is the sticker: the **rating bar** as a track the spine's full width, without its number (on the shelf only the bar, for comparing at a glance; the number is in the card and the list, and in the spine's name for screen readers); no sticker without a revealed rating. A book I haven't read, on the club's shelf, is quieter: the "not read yet" hatching, a `card-edge` border and bands, and the title in regular weight. Tapping a spine pulls it out (it rises 12px, 150ms, none with reduced motion) and its checkout card appears under that shelf (fade and 4px slide, off with reduced motion), focused; one open at a time, Escape or "Devolverlo al estante" puts it back and returns focus to the spine. The card: month and who picked it, title, author, stamp rule, the club's rating bar with its number and the later readers' average in `muted`, up to 3 quotes (the spoiler rule applies), then "Ir a la conversación", or, for a book I haven't read, what is waiting (counts only) and "Léelo ahora" in `button-stamp`. On a phone a shelf is one row that scrolls sideways (focusable and labelled, so a keyboard scrolls it too); from `md` up the spines wrap into rows that fit the column, each on its own plank. The open card is a region named by its title, with a visible `ring` outline while focused. "Ver como lista" shows the same books as ruled rows (with the rating bar and its number) and the same cards. On the club's shelf, this year's row starts with the **months to come**: an empty place for each month from this one to December that has no club book at all (a month with one, this month's or upcoming, is in the lists above), newest first like the spines (so December stands leftmost): a 192px tall outline with a 2px dashed `card-edge` border and no bottom edge. From `md` up, when they all fit beside the year's newest book, each is 44px wide with the short month at its foot in a `card-edge` box in bold uppercase `muted`; on a phone, and when they don't fit, they're thin (24px, no month: they aren't tap targets), and if even thin ones don't fit, only the soonest months that fit stand. They never make a row (or a plank) of their own. Decorative only (hidden from screen readers, not focusable, nothing happens on tap); never on past years or on "Míos", and no row of only empty places (in January, before a book of the year is on the shelf, there is no row for the year). The shelf card opens with a small tab of the book's cloth (48 by 8px, with the spine's edge) over its month, except for a book I haven't read (its spine is quiet, so is its card); a book page's header has a 6px edge of the cloth between the "←" and the title and author, like a spine's edge, with the lines under it starting where the title does. On the Club tab, "+ Añadir un libro" is a 44px row with a 2px dashed `card-edge` border at the end of the "Upcoming" list (dashed: not there yet), never under the shelf.
- **Rating bar** (a club rating, 2026-12-02, replacing the thermometer): ten small boxes in a row, the first round(score) filled (halves round up: 7.5 fills 8, 7.4 fills 7), in the text colour, no accent: it reads as a scale, not a progress bar. In a card, the list and a book's rating block: 10px boxes 2px apart with a 1.5px border, empty ones outlined, then the number in bold ("7,8", with the locale's decimal comma), the whole an image named "Nota del club: 7,8 de 10". On a spine's sticker: only the bar, as a track 4px short of the spine's inner width (2px each side) and 9px tall, with a 1px border in the spine's text colour; filled boxes solid text colour, empty ones holes onto the spine's own ground, 1px apart, so the filled length reads at a glance (a 3, a 6 and a 9 side by side are plainly different); hidden from screen readers since the spine's name carries the score.
- **Chapter heading in a feed**: uppercase tracked label ("CAP. 5") followed by a 1px `rule` that fills the row; on a chapter's own page it's the crumb ("NOTAS › CAP. 5").
- **Note**: byline in `typed` and `muted` (avatar, name, then position, edition page, time on separate spans), body in Literata 16px. Replies are indented with a 2px `stamp` left border.
- **Ahead marker** ("Aínda non chegaches"): a box with a 2px dashed `stamp` border, rotated -1°, an uppercase tracked heading in `stamp` and the count sentence in body text.
- **Not read yet**: diagonal hatching of `card` and `hatch`.
- **Controls**: 44px tall minimum, 1.5px `ink` borders, 16px text. Primary is `ink` filled; secondary is outlined in `ink`.

![Navigation map](docs/navigation.svg)

*The page tree under the four sections, with each screen's "←" target, the crumbs and the ways sideways, and where actions and notifications land.*

## Do's and Don'ts

- Do keep one accent: if something red isn't yours or isn't a call to action, it shouldn't be red. The binding cloths aren't accents: they only say which book (its spine, card and header), never that something is yours or needs doing.
- Do rotate only stamp text, and only a few degrees; respect `prefers-reduced-motion` for any stamping animation.
- Don't use "·" as a separator anywhere: put things on separate lines, in separate spans with spacing, or in parentheses.
- Don't add paper textures, grain, drop shadows with blur, gradients or emoji decoration (members' avatars are the only emoji).
- Don't use cards for lists; use ruled lines.
- Don't add a second typeface: labels get their character from uppercase and tracking, not from another font.
- Don't show positions of hidden content in any of these components (the ahead marker says how many, never where).
