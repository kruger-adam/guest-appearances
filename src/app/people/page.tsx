import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import PeopleManager from "@/components/PeopleManager";
import FeedLink from "@/components/FeedLink";
import SignOutButton from "@/components/SignOutButton";
import type { FeedItem, Person } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PeoplePage() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: people }, { data: token }] = await Promise.all([
    supabase.from("ga_people").select("id, name, extra_queries, created_at").order("name"),
    supabase.rpc("ga_my_feed"),
  ]);
  const { data: items } = token
    ? await supabase.rpc("ga_feed_items", { p_token: token })
    : { data: [] };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const feedUrl = token ? `${proto}://${host}/feed/${token}` : "";

  // One row per episode, even when it features two people you follow.
  const merged = new Map<number, FeedItem & { people: string[] }>();
  for (const it of (items ?? []) as FeedItem[]) {
    const m = merged.get(it.track_id);
    if (m) m.people.push(it.person_name);
    else merged.set(it.track_id, { ...it, people: [it.person_name] });
  }
  const recent = [...merged.values()].slice(0, 40);

  return (
    <main className="container">
      <div className="ga-header">
        <div>
          <h1>Guest appearances</h1>
          <p className="subtitle" style={{ marginBottom: 0 }}>
            New podcast episodes where the people below are actually the guest.
          </p>
        </div>
        <SignOutButton />
      </div>

      <section className="ga-section">
        <h2>Your feed</h2>
        <div className="ga-card">
          {feedUrl ? <FeedLink url={feedUrl} /> : <p className="ga-msg err">Couldn&apos;t load your feed link.</p>}
          <ol className="ga-steps">
            <li>Copy the link and paste it into the search bar in Pocket Casts (Podcasts or Discover tab), then subscribe.</li>
            <li>Turn on notifications for the show to hear about new appearances.</li>
            <li>Keep the link private: anyone who has it can see your feed.</li>
          </ol>
        </div>
      </section>

      <section className="ga-section">
        <h2>People</h2>
        <div className="ga-card">
          <PeopleManager people={(people ?? []) as Person[]} />
        </div>
      </section>

      <section className="ga-section">
        <h2>Recent appearances</h2>
        {recent.length === 0 ? (
          <p className="ga-hint">
            Nothing yet. The daily check runs on its own; new people get their last 30 days added on the next run.
          </p>
        ) : (
          <div className="episode-list">
            {recent.map((e) => (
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
                    <span>{new Date(e.published_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                    {e.duration_secs ? <span>{Math.round(e.duration_secs / 60)} min</span> : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
