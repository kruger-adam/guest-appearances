import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/people");

  return (
    <main className="container">
      <h1>Guest appearances</h1>
      <p className="subtitle">
        A podcast feed of new episodes where the people you follow are actually the guest.
      </p>
      <div className="ga-card">
        <p>
          Podcast apps don&apos;t sort a person&apos;s episodes by date, and keyword alerts
          mostly catch people talking <em>about</em> someone. This checks Apple Podcasts every
          day for the people on your list, keeps only the episodes where they take part, and
          puts those in a private feed you subscribe to in Pocket Casts or any podcast app.
        </p>
      </div>
      <p style={{ marginTop: "1.5rem" }}>
        <Link href="/login" className="btn-primary" style={{ display: "inline-block", width: "auto", padding: "0.6rem 1.4rem" }}>
          Sign in
        </Link>
      </p>
      <p className="ga-hint" style={{ marginTop: "2rem" }}>
        Open source:{" "}
        <a href="https://github.com/kruger-adam/guest-appearances" className="accent-text">
          github.com/kruger-adam/guest-appearances
        </a>
      </p>
    </main>
  );
}
