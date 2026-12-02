"use client";

import { useEffect, useState } from "react";
import { Button, ErrorNote, Field } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { errorMessage } from "@/lib/api";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("finance@tensae.internal");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Sign in · Tensae";
  }, []);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_0.9fr]">
      <section className="brand-gradient hidden flex-col justify-between px-14 py-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="inline-flex whitespace-nowrap">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-white font-semibold text-[#064758]">T</span>
          </span>
          <div>
            <p className="font-semibold tracking-[-0.01em]">Tensae</p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/70">Internal operations</p>
          </div>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-white/70">Three founders, one desk</p>
          <h1 className="mt-4 max-w-lg text-pretty text-4xl font-semibold tracking-tight">
            The ledger arrives on its own. The work of review stays here.
          </h1>
        </div>
        <p className="max-w-md text-pretty text-sm leading-[1.55] tracking-[-0.01em] text-white/75">
          Bank and mobile-money transfers sync from the companion app. Use this desk to label them, attach VAT evidence, assign field work, and keep meeting decisions tied to tasks.
        </p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <form onSubmit={(event) => void submit(event)} className="card w-full max-w-sm space-y-4 p-6">
          <div className="mb-6 lg:hidden">
            <p className="text-lg font-semibold">Tensae</p>
            <p className="text-sm text-muted-foreground">Sign in to the internal desk</p>
          </div>
          <h2 className="text-xl font-semibold">Sign in</h2>
          {error ? <ErrorNote message={error} /> : null}
          <Field label="Email">
            <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
          </Field>
          <Field label="Password">
            <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
          </Field>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Signing in…" : "Enter"}
          </Button>
        </form>
      </section>
    </div>
  );
}
