"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import PasswordInput from "@/components/PasswordInput";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [useLink, setUseLink] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const urlError = useSearchParams().get("error");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    if (useLink) {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${location.origin}/api/auth/callback?next=/people`,
        },
      });
      setLoading(false);
      if (error) {
        setError(/signups not allowed/i.test(error.message) ? "No account found for that email." : error.message);
      } else {
        setLinkSentTo(email);
      }
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/people");
      router.refresh();
    }
  }

  if (linkSentTo) {
    return (
      <div className="auth-container">
        <h1>Check your email</h1>
        <p className="subtitle">
          We sent a sign-in link to <strong>{linkSentTo}</strong>. Open it in this browser.
        </p>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <h1>Sign in</h1>
      {urlError && (
        <p className="auth-error">That link is invalid or has expired. Try again below.</p>
      )}
      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        {!useLink && (
          <label>
            Password
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
        )}
        {error && <p className="auth-error">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary">
          {useLink
            ? loading ? "Sending..." : "Email me a sign-in link"
            : loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <p className="auth-footer">
        <button type="button" className="auth-link-btn" onClick={() => { setUseLink(!useLink); setError(""); }}>
          {useLink ? "Use a password instead" : "Email me a sign-in link instead"}
        </button>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="container">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
