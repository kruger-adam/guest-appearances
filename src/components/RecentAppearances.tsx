"use client";

import { useState } from "react";
import type { FeedItem } from "@/lib/types";

type Item = FeedItem & { people: string[] };

const PAGE = 40;

export default function RecentAppearances({ items, names }: { items: Item[]; names: string[] }) {
  const [person, setPerson] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const counts = new Map<string, number>();
  for (const e of items) for (const p of e.people) counts.set(p, (counts.get(p) ?? 0) + 1);

  const filtered = person ? items.filter((e) => e.people.includes(person)) : items;
  const shown = showAll ? filtered : filtered.slice(0, PAGE);

  function pick(p: string | null) {
    setPerson(p);
    setShowAll(false);
  }

  if (items.length === 0) {
    return (
      <p className="ga-hint">
        Nothing yet. The daily check runs on its own; new people get their last 30 days added on the next run.
      </p>
    );
  }

  return (
    <div>
      <div className="ga-filters" role="group" aria-label="Filter by person">
        <button className={`ga-filter${person === null ? " on" : ""}`} onClick={() => pick(null)}>
          Everyone <span>{items.length}</span>
        </button>
        {names.map((n) => {
          const c = counts.get(n) ?? 0;
          return (
            <button
              key={n}
              className={`ga-filter${person === n ? " on" : ""}`}
              onClick={() => pick(person === n ? null : n)}
              disabled={c === 0}
            >
              {n} <span>{c}</span>
            </button>
          );
        })}
      </div>

      <div className="episode-list">
        {shown.map((e) => (
          <div className="episode" key={e.track_id}>
            <div className="episode-info">
              <div className="episode-podcast">
                {e.people.join(" & ")} · {e.show}
                {e.label === "unsure" && <span className="ga-badge">unsure</span>}
              </div>
              <a className="episode-title" href={e.apple_url ?? "#"} target="_blank" rel="noreferrer">
                {e.title}
              </a>
              <div className="episode-meta">
                <span>
                  {new Date(e.published_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                {e.duration_secs ? <span>{Math.round(e.duration_secs / 60)} min</span> : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      {filtered.length > shown.length && (
        <button className="ga-link" style={{ marginTop: "0.75rem" }} onClick={() => setShowAll(true)}>
          Show all {filtered.length}
        </button>
      )}
    </div>
  );
}
