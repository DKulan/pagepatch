"use client";

import { useActionState } from "react";

import { loginAction } from "@/app/login/actions";
import { initialLoginState } from "@/lib/auth/login-state";

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(
    loginAction,
    initialLoginState,
  );

  return (
    <form action={action} className="mt-8 space-y-5">
      {nextPath ? <input name="next" type="hidden" value={nextPath} /> : null}
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-200" htmlFor="email">
          Email
        </label>
        <input
          autoComplete="email"
          className="h-12 w-full rounded-xl border border-white/12 bg-black/20 px-4 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-300 focus:ring-3 focus:ring-emerald-300/15"
          id="email"
          name="email"
          placeholder="author@example.com"
          required
          type="email"
        />
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-200" htmlFor="password">
          Password
        </label>
        <input
          autoComplete="current-password"
          className="h-12 w-full rounded-xl border border-white/12 bg-black/20 px-4 text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-300 focus:ring-3 focus:ring-emerald-300/15"
          id="password"
          name="password"
          required
          type="password"
        />
      </div>
      <p aria-live="polite" className="min-h-6 text-sm text-rose-300">
        {state.message}
      </p>
      <button
        className="flex h-12 w-full items-center justify-center rounded-full bg-emerald-300 px-5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-200 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
        disabled={pending}
        type="submit"
      >
        {pending ? "Checking session…" : "Continue as author"}
      </button>
    </form>
  );
}
