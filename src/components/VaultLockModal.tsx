import React, { FormEvent, useEffect, useState } from "react";
import { LockKeyhole, Unlock } from "lucide-react";

interface VaultLockModalProps {
  isOpen: boolean;
  mode: "lock" | "unlock";
  vaultName: string;
  onClose: () => void;
  onLock: () => void;
  onUnlock: (password: string) => Promise<void>;
}

export const VaultLockModal: React.FC<VaultLockModalProps> = ({
  isOpen,
  mode,
  vaultName,
  onClose,
  onLock,
  onUnlock,
}) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPassword("");
    setError(null);
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const submitUnlock = async () => {
    setError(null);
    if (!password) {
      setError("Enter your local account password.");
      return;
    }
    setIsBusy(true);
    try {
      await onUnlock(password);
    } catch (unlockError) {
      setError(unlockError instanceof Error ? unlockError.message : "Unable to unlock vault.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (mode === "lock") {
      onLock();
      return;
    }
    await submitUnlock();
  };

  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-paper p-7 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            {mode === "lock" ? <LockKeyhole size={24} /> : <Unlock size={24} />}
          </div>
          <h2 className="font-serif text-2xl font-bold">{mode === "lock" ? "Lock vault" : "Unlock vault"}</h2>
          <p className="mt-2 text-sm text-muted">{vaultName}</p>
        </div>

        {mode === "lock" ? (
          <p className="mb-6 rounded-2xl bg-bg p-4 text-sm leading-relaxed text-muted">
            This vault will require your local account password the next time it is opened. The Markdown files remain local and readable as normal files.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm outline-none focus:border-accent" placeholder="Local account password" autoFocus />
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-600">{error}</p>}
          </form>
        )}

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-muted hover:bg-bg">Cancel</button>
          <button type="button" onClick={mode === "unlock" ? submitUnlock : onLock} disabled={isBusy} className="primary-button px-5 py-2">
            {isBusy ? "Checking…" : mode === "lock" ? "Lock Vault" : "Unlock Vault"}
          </button>
        </div>
      </div>
    </div>
  );
};
