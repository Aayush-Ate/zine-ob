import { invoke } from "@tauri-apps/api/core";

/** `window.confirm` does not block in the desktop webview, so ask natively. */
export const ask = (title: string, message: string, action: string) =>
  invoke<boolean>("confirm", { title, message, action });

export const openUrl = (url: string) => invoke<void>("open_url", { url });
export const reveal = (vaultId: string, path?: string) => invoke<void>("reveal", { vaultId, path });
export const pickFolder = () => invoke<string | null>("pick_folder");
export const obsidianVaults = () => invoke<string[]>("obsidian_vaults");
export const fullName = () => invoke<string>("full_name");

/** Returns the chosen path, or null when the save dialog is cancelled. */
export async function saveFile(name: string, data: Blob | string) {
  const bytes = new Uint8Array(await new Blob([data]).arrayBuffer());
  return invoke<string | null>("export_file", { name, data: Array.from(bytes) });
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
