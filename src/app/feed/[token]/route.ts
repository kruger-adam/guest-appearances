import type { NextRequest } from "next/server";
import { createAnonClient } from "@/lib/supabase/server";
import type { FeedItem } from "@/lib/types";

export const dynamic = "force-dynamic";

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// Apple episode links look like https://podcasts.apple.com/us/podcast/<show>/id<showId>?i=<episodeId>.
// Pocket Casts opens a show from its Apple ID, so link there to play the original episode.
function pocketCastsShowUrl(appleUrl: string | null) {
  const id = appleUrl?.match(/\/id(\d+)/)?.[1];
  return id ? `https://pca.st/itunes/${id}` : null;
}

function cdata(s: string) {
  return `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

export async function GET(request: NextRequest, ctx: RouteContext<"/feed/[token]">) {
  const { token } = await ctx.params;
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response("Not found", { status: 404 });

  const { data, error } = await createAnonClient().rpc("ga_feed_items", { p_token: token });
  if (error) return new Response("Feed unavailable", { status: 500 });

  // One item per episode, naming everyone you follow who is on it.
  const byTrack = new Map<number, FeedItem & { people: string[] }>();
  for (const it of (data ?? []) as FeedItem[]) {
    const m = byTrack.get(it.track_id);
    if (m) m.people.push(it.person_name);
    else byTrack.set(it.track_id, { ...it, people: [it.person_name] });
  }

  const origin = new URL(request.url).origin;
  const items = [...byTrack.values()]
    .filter((e) => e.audio_url)
    .map((e) => {
      const who = e.people.join(" & ");
      const pcUrl = pocketCastsShowUrl(e.apple_url);
      const title = `${e.label === "unsure" ? "(unsure) " : ""}${who} on ${e.show}: ${e.title}`;
      const body =
        (e.label === "unsure" ? `<p><em>Not sure ${esc(who)} takes part: ${esc(e.why ?? "")}</em></p>` : "") +
        `<p>${esc(e.description ?? "")}</p>` +
        (pcUrl
          ? `<p><a href="${esc(pcUrl)}">Open ${esc(e.show)} in Pocket Casts</a> to play the original episode there.</p>`
          : "") +
        (e.apple_url ? `<p><a href="${esc(e.apple_url)}">Original episode on Apple Podcasts</a></p>` : "");
      return [
        "<item>",
        `<title>${esc(title)}</title>`,
        `<description>${cdata(body)}</description>`,
        e.apple_url ? `<link>${esc(e.apple_url)}</link>` : "",
        `<guid isPermaLink="false">guest-appearances-${e.track_id}</guid>`,
        `<pubDate>${new Date(e.published_at).toUTCString()}</pubDate>`,
        `<enclosure url="${esc(e.audio_url!)}" length="0" type="audio/mpeg"/>`,
        e.duration_secs ? `<itunes:duration>${e.duration_secs}</itunes:duration>` : "",
        `<itunes:author>${esc(e.show)}</itunes:author>`,
        "</item>",
      ]
        .filter(Boolean)
        .join("");
    });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
<channel>
<title>Guest appearances</title>
<link>${esc(origin)}/people</link>
<description>New podcast episodes where the people you follow are actually the guest.</description>
<language>en</language>
<itunes:author>Guest appearances</itunes:author>
<itunes:image href="${esc(origin)}/cover.png"/>
<itunes:explicit>false</itunes:explicit>
<itunes:block>Yes</itunes:block>
${items.join("\n")}
</channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=900",
    },
  });
}
