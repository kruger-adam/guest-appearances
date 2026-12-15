"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Person } from "@/lib/types";

export default function PeopleManager({ people }: { people: Person[] }) {
  const [name, setName] = useState("");
  const [extra, setExtra] = useState("");
  const [list, setList] = useState("");
  const [bulk, setBulk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const router = useRouter();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 3) return;
    setBusy(true);
    setMsg(null);
    const extra_queries = extra
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const { error } = await createClient().from("ga_people").insert({ name: clean, extra_queries });
    setBusy(false);
    if (error) {
      setMsg({
        text: /duplicate|unique/i.test(error.message) ? `${clean} is already on your list.` : error.message,
        err: true,
      });
      return;
    }
    setName("");
    setExtra("");
    setMsg({ text: `Added ${clean}. Their appearances from the last 30 days arrive with the next daily check.` });
    router.refresh();
  }

  // Paste mode: one person per line, "Name" or "Name, extra search, extra search".
  async function addList(e: React.FormEvent) {
    e.preventDefault();
    const seen = new Set<string>();
    const rows: { name: string; extra_queries: string[] }[] = [];
    const bad: string[] = [];
    for (const line of list.split("\n")) {
      const [first, ...rest] = line.split(",").map((s) => s.trim().replace(/\s+/g, " "));
      if (!first) continue;
      if (first.length < 3 || first.length > 80) {
        bad.push(first);
        continue;
      }
      const key = first.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ name: first, extra_queries: rest.filter(Boolean) });
    }
    if (rows.length === 0) return;
    setBusy(true);
    setMsg(null);
    const { data, error } = await createClient()
      .from("ga_people")
      .upsert(rows, { onConflict: "user_id,person_key", ignoreDuplicates: true })
      .select("id");
    setBusy(false);
    if (error) {
      setMsg({ text: error.message, err: true });
      return;
    }
    const added = data?.length ?? 0;
    const parts = [`Added ${added} ${added === 1 ? "person" : "people"}.`];
    if (rows.length > added) parts.push(`${rows.length - added} already on your list.`);
    if (bad.length) parts.push(`Skipped (name must be 3 to 80 characters): ${bad.join(", ")}.`);
    setList("");
    setMsg({ text: parts.join(" "), err: bad.length > 0 });
    router.refresh();
  }

  async function remove(p: Person) {
    if (!window.confirm(`Remove ${p.name}? Their episodes leave your feed.`)) return;
    setBusy(true);
    const { error } = await createClient().from("ga_people").delete().eq("id", p.id);
    setBusy(false);
    setMsg(error ? { text: error.message, err: true } : { text: `Removed ${p.name}.` });
    router.refresh();
  }

  return (
    <div>
      {people.length === 0 ? (
        <p className="ga-hint">No one yet. Add someone below.</p>
      ) : (
        <div>
          {people.map((p) => (
            <div className="ga-person" key={p.id}>
              <div>
                <div className="ga-person-name">{p.name}</div>
                {p.extra_queries?.length > 0 && (
                  <div className="ga-chips">
                    {p.extra_queries.map((q) => (
                      <span className="ga-chip" key={q} title="Extra search">
                        also searches: {q}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button className="ga-remove" onClick={() => remove(p)} disabled={busy}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {bulk ? (
        <form className="ga-add" onSubmit={addList}>
          <textarea
            rows={8}
            placeholder={"One person per line. Add extra searches after commas:\nDario Amodei, Amodei\nYoshua Bengio"}
            value={list}
            onChange={(e) => setList(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Saving..." : "Add everyone"}
          </button>
          <button type="button" className="ga-link" onClick={() => setBulk(false)}>
            Add one person instead
          </button>
          {msg && <p className={`ga-msg${msg.err ? " err" : ""}`}>{msg.text}</p>}
        </form>
      ) : (
      <form className="ga-add" onSubmit={add}>
        <input
          placeholder="Full name, e.g. Dario Amodei"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={3}
          maxLength={80}
        />
        <input
          placeholder="Optional extra searches, comma-separated, e.g. Amodei"
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
        />
        <span className="field-hint">
          Use the full name as it usually appears in episode titles. Extra searches catch episodes
          that list the name differently (a surname alone, a nickname, another spelling).
        </span>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving..." : "Add person"}
        </button>
        <button type="button" className="ga-link" onClick={() => setBulk(true)}>
          Paste a list instead
        </button>
        {msg && <p className={`ga-msg${msg.err ? " err" : ""}`}>{msg.text}</p>}
      </form>
      )}
    </div>
  );
}
