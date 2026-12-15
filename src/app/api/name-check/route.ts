import type { NextRequest } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { cleanName, namesIn, tokens } from "@/lib/names";

// Spelling check for the people page: how many Apple Podcasts episodes name this person.
// Signed-in users only, so the route can't be used as an open proxy.
export async function GET(request: NextRequest) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });

  const name = cleanName(request.nextUrl.searchParams.get("name") ?? "");
  if (name.length < 3 || name.length > 80 || tokens(name).length === 0) {
    return Response.json({ error: "Name must be 3 to 80 characters" }, { status: 400 });
  }

  const url =
    "https://itunes.apple.com/search?" +
    new URLSearchParams({ term: name, media: "podcast", entity: "podcastEpisode", limit: "200" });
  let results: { trackName?: string; description?: string; releaseDate?: string; collectionName?: string }[];
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "guest-appearances/1.0 (+https://github.com/kruger-adam/guest-appearances)" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(String(r.status));
    results = (await r.json()).results ?? [];
  } catch {
    return Response.json({ error: "Apple Podcasts didn't answer" }, { status: 502 });
  }

  const variant = [tokens(name)];
  const named = results.filter((x) =>
    namesIn(`${x.trackName ?? ""} ${(x.description ?? "").replace(/<[^>]+>/g, " ")}`, variant),
  );
  const newest = named
    .map((x) => x.releaseDate ?? "")
    .filter(Boolean)
    .sort()
    .at(-1);

  return Response.json(
    { name, named: named.length, newest: newest ?? null },
    { headers: { "Cache-Control": "private, max-age=3600" } },
  );
}
