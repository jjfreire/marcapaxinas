// The id of a shelf card's title: set on the server card's heading, and
// named by the client wrapper that shows it (components/bookshelf.tsx).
// Not in a "use client" module, so the server can call it.
export const shelfCardTitleId = (bookId: string) => `shelf-card-${bookId}`;
