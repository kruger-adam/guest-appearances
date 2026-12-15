// Name matching, kept in step with pipeline/run.py (fold, tokens, names_in).

export function fold(s: string): string {
  return (s ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function tokens(name: string): string[] {
  return (fold(name).match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 2);
}

export function namesIn(text: string, variants: string[][]): boolean {
  const t = fold(text);
  return variants.some(
    (toks) => toks.length > 0 && toks.every((x) => new RegExp(`\\b${x}\\b`).test(t)),
  );
}

export function cleanName(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}
