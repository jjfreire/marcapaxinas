// Two members can't share a name (decided 2026-12-09): "Ana", "ana" and
// "Aná " are the same, so mentions and lists stay unambiguous. Compared by
// this key: trimmed, inner spaces collapsed, lowercase, without accents.
export function memberNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

// A member deleted for good (decided 2026-12-09) keeps their row, since
// what they wrote points to it, but with an empty name and no avatar.
// Wherever a name may be theirs it's shown through this, as "Former
// member" in the viewer's language.
export const FORGOTTEN_NAME = "";

export function shownName(name: string, formerMember: string): string {
  return name === FORGOTTEN_NAME ? formerMember : name;
}
