"use client";

import { useState } from "react";

export default function FeedLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="ga-feed-url">
      <code>{url}</code>
      <button type="button" className="btn-secondary" onClick={copy} style={{ width: "auto", whiteSpace: "nowrap" }}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
