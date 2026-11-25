import type { Dictionary } from "./es";

export const en: Dictionary = {
  common: {
    save: "Save",
    saved: "Saved.",
    forbidden: "Only club admins can do this.",
    invalidForm: "Check the highlighted fields.",
    required: "Required.",
    tooLong: "Too long.",
    invalid: "Not valid.",
  },
  nav: {
    home: "Home",
    club: "Club",
    me: "My account",
  },
  units: {
    chapter: {
      name: "By chapter",
      short: "ch. {n}",
      length: "Number of chapters",
    },
    page: {
      name: "By page",
      short: "p. {n}",
      length: "Number of pages",
    },
    percent: {
      name: "By percentage",
      short: "{n}%",
      length: "Percentage",
    },
  },
  welcome: {
    title: "You need an invite",
    body: "Ask someone in the club for the invite link to get in.",
  },
  join: {
    title: "Join the club",
    titleFirst: "Create the club",
    firstHelp: "You're the first one here: the club starts with you, and you'll be its admin.",
    clubName: "Club name",
    name: "Your name",
    avatar: "Pick an icon",
    submit: "Join",
    invalidInvite: "This invite link isn't valid.",
  },
  home: {
    noBook: "No books yet.",
    addFirstBook: "Add the first book",
    addBook: "Add a book",
    pickedBy: "Picked by {name}",
    meeting: "Meetup: {date}",
    meetingPlace: "at {place}",
    progressTitle: "Where we are",
    notStarted: "Not started",
    finished: "Finished",
    myProgress: "I've read up to…",
    upcoming: "Next book",
  },
  book: {
    newTitle: "New book",
    title: "Title",
    author: "Author",
    month: "Month",
    pickedBy: "Picked by",
    nobody: "Nobody in particular",
    meetingAt: "Meetup date and time",
    meetingPlace: "Meetup place",
    optional: "optional",
    submit: "Create book",
    percentNote: "Progress goes from 1 to 100%.",
  },
  club: {
    title: "Club settings",
    name: "Club name",
    anchorUnit: "How we track progress",
    anchorHelp:
      "Applies to new books. By chapter works even if everyone reads a different edition.",
    editWindow: "Minutes to edit a note after posting it",
  },
  me: {
    title: "My account",
    language: "Language",
    devices: "Log in on another device",
    devicesHelp:
      "Generate a one-time link and open it on the other phone or computer. It expires in 15 minutes.",
    generate: "Generate link",
    copy: "Copy",
    copied: "Copied",
    logout: "Log out on this device",
  },
  login: {
    title: "Log in on this device",
    body: "You'll log in as {name}.",
    submit: "Log in",
    invalid:
      "This link has expired or was already used. Generate a new one from a device where you're logged in.",
  },
};
