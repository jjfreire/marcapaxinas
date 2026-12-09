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
