// Lengths of the fields that aren't members' writing, read by Zod in the
// actions and by `maxLength`/`max` in the forms, so the two never drift.
// What members write (notes, takes, quotes…) is `limits` in db/schema.ts,
// also enforced by CHECKs. No imports: client forms use it too.
export const fieldLimits = {
  title: 200,
  author: 200,
  place: 200,
  memberName: 40,
  clubName: 60,
  // A book's chapters or pages, and a page in your edition.
  bookLength: 10_000,
} as const;
