import React, { FormEvent, useEffect, useState } from "react";
import { KeyRound, LockKeyhole, Mail, UserRound } from "lucide-react";
import type { LocalAccount } from "../lib/localAccount";

interface LocalAccountGateProps {
  account: LocalAccount | null;
  isOpen: boolean;
  defaultName: string;
  defaultEmail: string;
  onCreate: (profile: { name: string; email: string; password: string }) => Promise<void>;
  onLogin: (password: string) => Promise<void>;
  onReset?: () => void;
  onCancel?: () => void;
}

export const LocalAccountGate: React.FC<LocalAccountGateProps> = ({
  account,
  isOpen,
  defaultName,
  defaultEmail,
  onCreate,
  onLogin,
  onReset,
  onCancel,
}) => {
  const isSetup = !account;
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(defaultName);
    setEmail(account?.email || defaultEmail);
    setPassword("");
    setConfirmation("");
    setError(null);
  }, [account, defaultEmail, defaultName, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (isSetup) {
      if (!name.trim() || !email.trim()) {
        setError("Add your name and email.");
        return;
      }
      if (password.length < 8) {
        setError("Use at least 8 characters for the local account password.");
        return;
      }
      if (password !== confirmation) {
        setError("Passwords do not match.");
        return;
      }
    } else if (!password) {
      setError("Enter your local account password.");
      return;
    }

    setIsBusy(true);
    try {
      if (isSetup) {
        await onCreate({ name: name.trim(), email: email.trim(), password });
      } else {
        await onLogin(password);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to continue.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-bg/95 p-6 backdrop-blur-xl">
      <div className="w-full max-w-md rounded-[2rem] border border-line bg-paper p-8 shadow-2xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/20">
            {isSetup ? <KeyRound size={28} /> : <LockKeyhole size={28} />}
          </div>
          <p className="mb-2 text-[11px] font-bold text-accent">
            Zine
          </p>
          <h1 className="font-serif text-3xl font-bold text-ink">
            {isSetup ? "Set a password" : "Unlock your workspace"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            This hides your notes inside Zine. The Markdown files themselves are not encrypted.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSetup && (
            <>
              <label className="relative block">
                <UserRound size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-xl border border-line bg-bg px-10 py-3 text-sm outline-none focus:border-accent" placeholder="Your name" autoFocus />
              </label>
              <label className="relative block">
                <Mail size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-line bg-bg px-10 py-3 text-sm outline-none focus:border-accent" placeholder="you@example.com" />
              </label>
            </>
          )}

          {!isSetup && <p className="rounded-xl bg-bg px-4 py-3 text-sm text-muted">{account.email}</p>}

          <label className="relative block">
            <LockKeyhole size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-line bg-bg px-10 py-3 text-sm outline-none focus:border-accent" placeholder={isSetup ? "Create password (8+ characters)" : "Local account password"} autoComplete={isSetup ? "new-password" : "current-password"} />
          </label>

          {isSetup && (
            <label className="relative block">
              <LockKeyhole size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-xl border border-line bg-bg px-10 py-3 text-sm outline-none focus:border-accent" placeholder="Confirm password" autoComplete="new-password" />
            </label>
          )}

          {error && <p className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-400">{error}</p>}

          <button type="submit" disabled={isBusy} className="primary-button flex w-full items-center justify-center gap-2 py-3 disabled:cursor-wait disabled:opacity-60">
            {isBusy ? "Checking…" : isSetup ? "Turn on password lock" : "Unlock workspace"}
          </button>
        </form>

        {isSetup && onCancel && (
          <button type="button" onClick={onCancel} className="mt-4 w-full text-xs text-muted hover:text-ink">Cancel</button>
        )}

        {!isSetup && onReset && (
          <div className="mt-4 text-center">
            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="text-xs text-muted underline hover:text-accent transition-colors"
              >
                Forgot password? Reset login
              </button>
            ) : (
              <div className="rounded-xl border border-line bg-bg px-4 py-3">
                <p className="text-xs leading-relaxed text-muted">
                  Reset removes this login only. Your Markdown notes stay on this device.
                </p>
                <div className="mt-3 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="rounded-lg px-4 py-1.5 text-xs text-muted hover:bg-paper"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingReset(false);
                      onReset();
                    }}
                    className="rounded-lg bg-accent px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Reset login
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-[11px] leading-relaxed text-muted">
          Keep your password safe. Because this app is offline-first, there is no remote password reset.
        </p>
      </div>
    </div>
  );
};
