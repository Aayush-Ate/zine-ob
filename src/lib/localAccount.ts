import type { UserProfile } from "./types";

export const LOCAL_ACCOUNT_STORAGE_KEY = "zine-local-account";
export const VAULT_LOCKS_STORAGE_KEY = "zine-vault-locks";

export interface LocalAccount extends UserProfile {
  id: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
}

function readStorage(key: string) {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The app can still operate for the current session if storage is unavailable.
  }
}

export function readLocalAccount(): LocalAccount | null {
  const raw = readStorage(LOCAL_ACCOUNT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const account = JSON.parse(raw) as LocalAccount;
    if (!account?.id || !account?.email || !account?.passwordHash) return null;
    return account;
  } catch {
    return null;
  }
}

export function saveLocalAccount(account: LocalAccount) {
  writeStorage(LOCAL_ACCOUNT_STORAGE_KEY, JSON.stringify(account));
}

export function readVaultLocks(): Record<string, boolean> {
  const raw = readStorage(VAULT_LOCKS_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => value === true),
    );
  } catch {
    return {};
  }
}

export function saveVaultLocks(locks: Record<string, boolean>) {
  writeStorage(VAULT_LOCKS_STORAGE_KEY, JSON.stringify(locks));
}

/** Wipe the local login (account + vault locks) while leaving Markdown vaults on disk. */
export function clearLocalAccount() {
  try {
    window.localStorage.removeItem(LOCAL_ACCOUNT_STORAGE_KEY);
  } catch {
    // Storage may already be unavailable; account state still resets in memory.
  }
  try {
    window.localStorage.removeItem(VAULT_LOCKS_STORAGE_KEY);
    window.localStorage.removeItem("zine-ai-settings");
  } catch {
    // Same as above.
  }
}
