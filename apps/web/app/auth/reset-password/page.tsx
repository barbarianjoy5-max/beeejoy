"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { insforge } from "@/lib/insforge";

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;

    const validateRecoveryLink = async () => {
      try {
        const url = new URL(window.location.href);
        const query = url.searchParams;
        const tokenHash = query.get("token_hash");
        const type = query.get("type");
        const code = query.get("code");
        const linkError =
          query.get("error_description") || query.get("error");

        if (linkError) {
          throw new Error(decodeURIComponent(linkError.replace(/\+/g, " ")));
        }

        if (tokenHash && type === "recovery") {
          const { error: verifyError } = await insforge.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (verifyError) throw verifyError;
        } else if (code) {
          const { error: exchangeError } =
            await insforge.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        }

        const { data, error: sessionError } = await insforge.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) {
          throw new Error("This password reset link is invalid or has expired. Please request a new reset email.");
        }

        if (active) setAuthorized(true);
      } catch (err: any) {
        if (active) {
          setError(
            err?.message ||
              "Could not verify this reset link. Please request a new one."
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    };

    void validateRecoveryLink();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await insforge.auth.updateUser({
        password,
      });
      if (updateError) throw updateError;
      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setError(err?.message || "Could not update your password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-7 shadow-2xl">
        <div className="mb-6 text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-amber-400">BEESOFT</p>
          <h1 className="mt-3 text-2xl font-bold">Reset your password</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Choose a new password for your BEESOFT account.
          </p>
        </div>

        {checking ? (
          <p className="py-8 text-center text-sm text-zinc-400">Verifying your secure reset link…</p>
        ) : success ? (
          <div className="space-y-4 text-center">
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
              Your password has been updated successfully.
            </p>
            <Link
              href="/"
              className="inline-flex w-full justify-center rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400"
            >
              Return to BEESOFT
            </Link>
          </div>
        ) : authorized ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="mb-2 block text-sm font-medium text-zinc-300">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-zinc-300">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Enter the password again"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || password.length < 6 || !confirmPassword}
              className="w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Updating password…" : "Update password"}
            </button>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
              {error}
            </p>
            <Link
              href="/"
              className="inline-flex w-full justify-center rounded-xl border border-zinc-700 px-4 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              Return to BEESOFT and request a new reset email
            </Link>
          </div>
        )}

        {error && authorized && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
