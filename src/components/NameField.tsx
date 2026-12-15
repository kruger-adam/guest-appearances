"use client";

import { useEffect, useRef, useState } from "react";
import { cleanName, tokens } from "@/lib/names";

export type Check =
  | { state: "idle" }
  | { state: "loading"; name: string }
  | { state: "done"; name: string; named: number; newest: string | null }
  | { state: "error"; name: string };

type Suggestion = { id: string; name: string; description: string };

const WD = "https://www.wikidata.org/w/api.php";
// Wikidata also holds talks, episodes and name pages; keep people.
const NOT_A_PERSON =
  /(podcast episode|episode of|scholarly article|wikimedia|family name|given name|surname|\bTED\b|talk by|talk given|lecture by|lecture given|book by|album by|song by|\d{4} film)/i;

async function searchWikidata(q: string, signal: AbortSignal): Promise<Suggestion[]> {
  const params = new URLSearchParams({
    action: "wbsearchentities", search: q, language: "en", uselang: "en",
    type: "item", limit: "10", format: "json", origin: "*",
  });
  const r = await fetch(`${WD}?${params}`, { signal });
  if (!r.ok) return [];
  const d = await r.json();
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  for (const x of d.search ?? []) {
    // The matched text is the name as people type it ("Daniel Kokotajlo"),
    // where the main label can carry a middle name ("Daniel Bendisi Kokotajlo").
    const name = cleanName(x.match?.type === "alias" ? x.match.text : x.label ?? "");
    const description: string = x.description ?? "";
    if (!name || /[:|#?]/.test(name) || name.split(" ").length > 5) continue;
    if (NOT_A_PERSON.test(description)) continue;
    const key = `${name.toLowerCase()}|${description}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: x.id, name, description });
  }
  // People with a description first: they're the ones you can tell apart.
  return out.sort((a, b) => Number(!a.description) - Number(!b.description)).slice(0, 6);
}

// Other names Wikidata lists that would find different episodes (not the same
// name with a middle name added, not the same name with accents).
async function otherNames(id: string, name: string): Promise<string[]> {
  const params = new URLSearchParams({
    action: "wbgetentities", ids: id, props: "labels|aliases", languages: "en",
    format: "json", origin: "*",
  });
  try {
    const r = await fetch(`${WD}?${params}`);
    if (!r.ok) return [];
    const e = (await r.json()).entities?.[id];
    const all: string[] = [e?.labels?.en?.value, ...(e?.aliases?.en ?? []).map((a: { value: string }) => a.value)];
    const base = tokens(name);
    const out: string[] = [];
    for (const raw of all) {
      if (!raw) continue;
      const alt = cleanName(raw);
      const t = tokens(alt);
      if (t.length < 2 || t.length > 4 || /[:|#?]/.test(alt)) continue;
      if (base.every((b) => t.includes(b))) continue; // same name, or the name plus extras
      if (out.some((o) => o.toLowerCase() === alt.toLowerCase())) continue;
      out.push(alt);
    }
    return out.slice(0, 3);
  } catch {
    return [];
  }
}

export default function NameField({
  value,
  onChange,
  onOtherNames,
  check,
  onCheck,
}: {
  value: string;
  onChange: (v: string) => void;
  onOtherNames: (names: string[]) => void;
  check: Check;
  onCheck: (c: Check) => void;
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const skipSearch = useRef(false);
  const checkFor = useRef("");

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    const q = cleanName(value);
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      try {
        const s = await searchWikidata(q, ac.signal);
        setSuggestions(s);
        setActive(-1);
        setOpen(true);
      } catch {
        // Suggestions are a nicety; typing still works without them.
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [value]);

  async function runCheck(name: string) {
    const n = cleanName(name);
    if (n.length < 3 || checkFor.current === n) return;
    checkFor.current = n;
    onCheck({ state: "loading", name: n });
    try {
      const r = await fetch(`/api/name-check?name=${encodeURIComponent(n)}`);
      if (checkFor.current !== n) return;
      if (!r.ok) throw new Error();
      const d = await r.json();
      onCheck({ state: "done", name: n, named: d.named, newest: d.newest });
    } catch {
      if (checkFor.current === n) onCheck({ state: "error", name: n });
    }
  }

  async function pick(s: Suggestion) {
    skipSearch.current = true;
    onChange(s.name);
    setOpen(false);
    runCheck(s.name);
    onOtherNames(await otherNames(s.id, s.name));
  }

  function chooseTyped() {
    setOpen(false);
    runCheck(value);
  }

  const typed = cleanName(value);
  const showTyped = typed.length >= 3 && !suggestions.some((s) => s.name.toLowerCase() === typed.toLowerCase());
  const options = [...suggestions.map((s) => ({ kind: "s" as const, s })), ...(showTyped ? [{ kind: "t" as const }] : [])];

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || options.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      const o = options[active];
      if (o.kind === "s") pick(o.s);
      else chooseTyped();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="ga-suggest">
      <input
        placeholder="Start typing a name, e.g. Dario Amodei"
        value={value}
        onChange={(e) => {
          checkFor.current = "";
          onCheck({ state: "idle" });
          onOtherNames([]);
          onChange(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onBlur={() => {
          setTimeout(() => setOpen(false), 150);
          if (tokens(value).length >= 2) runCheck(value);
        }}
        required
        minLength={3}
        maxLength={80}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {open && options.length > 0 && (
        <ul className="ga-suggest-list" role="listbox">
          {options.map((o, i) => (
            <li
              key={o.kind === "s" ? o.s.id : "typed"}
              role="option"
              aria-selected={i === active}
              className={`ga-suggest-item${i === active ? " on" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                if (o.kind === "s") pick(o.s);
                else chooseTyped();
              }}
            >
              {o.kind === "s" ? (
                <>
                  <span className="ga-suggest-name">{o.s.name}</span>
                  {o.s.description && <span className="ga-suggest-desc">{o.s.description}</span>}
                </>
              ) : (
                <span className="ga-suggest-name">Use &ldquo;{typed}&rdquo; as typed</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <CheckLine check={check} />
    </div>
  );
}

function CheckLine({ check }: { check: Check }) {
  if (check.state === "idle") return null;
  if (check.state === "loading") return <p className="ga-check">Checking Apple Podcasts…</p>;
  if (check.state === "error")
    return <p className="ga-check">Couldn&apos;t check the spelling right now. You can still add them.</p>;
  if (check.named === 0)
    return (
      <p className="ga-check warn">
        No episodes on Apple Podcasts name &ldquo;{check.name}&rdquo;. Check the spelling, or add them anyway if
        they&apos;re new to podcasts.
      </p>
    );
  const newest = check.newest
    ? `, newest ${new Date(check.newest).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
    : "";
  return (
    <p className="ga-check ok">
      Found {check.named} episode{check.named === 1 ? "" : "s"} on Apple Podcasts that name {check.name}
      {newest}.
    </p>
  );
}
