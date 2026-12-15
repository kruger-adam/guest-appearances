export type Person = {
  id: string;
  name: string;
  extra_queries: string[];
  created_at: string;
};

export type FeedItem = {
  person_name: string;
  person_key: string;
  track_id: number;
  label: "guest" | "unsure";
  why: string | null;
  show: string;
  title: string;
  description: string | null;
  audio_url: string | null;
  apple_url: string | null;
  published_at: string;
  duration_secs: number | null;
};
