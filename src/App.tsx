import React, { useState, useEffect, useRef } from "react";

// Type declarations for Electron API
declare global {
  interface Window {
    electron?: {
      invoke: (channel: string, ...args: any[]) => Promise<any>;
    };
  }
}

import {
  Note,
  Vault,
  SidebarSection,
  INITIAL_PLUGINS,
  Plugin,
  AISettingsConfig,
  NotificationSettings,
  StorageSettings,
  ThemeConfig,
  ThemeType,
  UserProfile,
} from "./lib/types";

import { NoteEditor } from "./components/NoteEditor";
import { GraphView } from "./components/GraphView";

import { ZineLayout } from "./components/ZineLayout";

import { Archive } from "./components/Archive";

import { SearchModal } from "./components/SearchModal";

import { VaultModal } from "./components/VaultModal";

import { SystemPreviewModal } from "./components/SystemPreviewModal";

import { ThemeSettings } from "./components/ThemeSettings";

import { PluginBrowser } from "./components/PluginBrowser";

import { ProfileModal } from "./components/ProfileModal";

import { SecurityModal } from "./components/SecurityModal";
import { LocalAccountGate } from "./components/LocalAccountGate";
import { VaultLockModal } from "./components/VaultLockModal";

import {
  addExistingVault as addExistingVaultApi,
  createVault as createVaultApi,
  createVaultNote,
  deleteVault as deleteVaultApi,
  deleteVaultNote,
  importVaultFromFiles as importVaultFromFilesApi,
  listVaultNotes,
  listVaults as listVaultsApi,
  renameVault as renameVaultApi,
  saveVaultNote,
} from "./lib/vaultApi";

// Import local storage functions for Electron
import {
  addExistingVault as addExistingVaultLocal,
  createVault as createVaultLocal,
  createVaultNote as createVaultNoteLocal,
  deleteVault as deleteVaultLocal,
  deleteVaultNote as deleteVaultNoteLocal,
  importVaultFromFiles as importVaultFromFilesLocal,
  listVaultNotes as listVaultNotesLocal,
  listVaults as listVaultsLocal,
  renameVault as renameVaultLocal,
  saveVaultNote as saveVaultNoteLocal,
} from "./lib/vaultStorage";

import { downloadNoteAsHtml } from "./lib/exportHtml";
import {
  fetchCommunityPluginCatalog,
  importPluginFromGithubUrl,
  importThemeFromGithubUrl,
} from "./lib/githubImport";
import { exportNoteToPdfFast } from "./lib/exportPdf";
import { dedupeNotesById } from "./lib/utils";
import { upsertDrawingEmbedInNote } from "./lib/drawingEmbed";
import { getPluginCapability } from "./lib/pluginFeatures";
import { hashPassword, verifyPassword } from "./lib/security";
import {
  LocalAccount,
  clearLocalAccount,
  readLocalAccount,
  readVaultLocks,
  saveLocalAccount,
  saveVaultLocks,
} from "./lib/localAccount";
import { DrawingCreateModal } from "./components/DrawingCreateModal";
import { OnboardingModal } from "./components/OnboardingModal";
import {
  sfxClick,
  sfxDelete,
  sfxError,
  sfxNew,
  sfxSave,
  sfxSuccess,
  sfxTheme,
  sfxToggle,
} from "./lib/sfx";

const ExcalidrawDrawing = React.lazy(() =>
  import("./components/ExcalidrawDrawing").then((m) => ({ default: m.ExcalidrawDrawing })),
);

import {
  Search,
  MoreVertical,
  Edit2,
  Eye,
  Folder,
  Shield,
  Bell,
  Globe,
  Database,
  Plus,
  Puzzle,
  Download,
  Moon,
  Sun,
  Trash2,
  ExternalLink,
  UserCircle,
  Github,
  Lock,
  LockKeyhole,
  Printer,
  Columns,
  RefreshCw,
} from "lucide-react";

import { motion, AnimatePresence } from "motion/react";

const AI_SETTINGS_KEY = "zine-ai-settings";
const STORAGE_SETTINGS_KEY = "zine-storage-settings";
const NOTIFICATION_SETTINGS_KEY = "zine-notification-settings";

function readStorage(key: string) {
  try {
    return typeof window !== "undefined" && window.localStorage
      ? window.localStorage.getItem(key)
      : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Storage can be unavailable in private/sandboxed browser contexts.
  }
}

function parseStorageJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Helper to check if running in Electron
function getIsElectron() {
  return !!(window as any).electron?.invoke;
}

// Electron-aware save note function
async function saveNote(note: Note) {
  return getIsElectron()
    ? saveVaultNoteLocal(note)
    : saveVaultNote(note);
}

async function createNote(partial?: Partial<Note>) {
  return getIsElectron()
    ? createVaultNoteLocal(partial)
    : createVaultNote(partial);
}

// Electron-aware delete note function
async function deleteNote(id: string, vaultId?: string) {
  return getIsElectron()
    ? deleteVaultNoteLocal(id, vaultId)
    : deleteVaultNote(id, vaultId);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* PDF export: src/lib/exportPdf.ts */


const DEFAULT_CUSTOM_THEME: ThemeConfig = {
  type: "custom",
  fontSans: "Inter",
  fontSerif: "Newsreader",
  fontMono: "JetBrains Mono",
  colors: {
    bg: "#F2F0EA",
    paper: "#FFFFFF",
    ink: "#1A1A1A",
    muted: "#718096",
    accent: "#4F46E5",
    line: "#E2E8F0",
  },
};

/**
 * What makes a note worth writing back to disk. `updatedAt` changes on every
 * keystroke, so the rest of the fields are folded in to keep the comparison
 * honest and the disk quiet.
 */
function noteSignature(note: Note) {
  return [
    note.updatedAt ?? "",
    note.title,
    note.content.length,
    note.layoutType,
    note.archived ? "1" : "0",
    note.tags.join(","),
  ].join("|");
}

export default function App() {
  const [vaults, setVaults] = useState<Vault[]>([]);

  const [notes, setNotes] = useState<Note[]>([]);

  const [plugins, setPlugins] = useState<Plugin[]>(() => {
    const saved = readStorage("zine-plugins");

    if (!saved) return INITIAL_PLUGINS;
    try {
      const parsed = JSON.parse(saved) as unknown;
      const savedPlugins = Array.isArray(parsed) ? (parsed as Plugin[]) : [];
      const savedIds = new Set(savedPlugins.map((plugin) => plugin.id));
      return [
        ...savedPlugins,
        ...INITIAL_PLUGINS.filter((plugin) => !savedIds.has(plugin.id)),
      ];
    } catch {
      return INITIAL_PLUGINS;
    }
  });

  const [activeSection, setActiveSection] =
    useState<SidebarSection>("all-notes");

  const [selectedVaultId, setSelectedVaultId] =
    useState<string>("vault-local");

  const [selectedNoteId, setSelectedNoteId] = useState<string>("");

  const [viewMode, setViewMode] = useState<"edit" | "preview" | "both">("both");
  const [graphViewMode, setGraphViewMode] = useState<"cards" | "graph">("cards");

  const [theme, setTheme] = useState<ThemeType>(() => {
    const saved = readStorage("zine-theme");

    return (saved as ThemeType) || "light";
  });

  const [customThemeConfig, setCustomThemeConfig] = useState<ThemeConfig>(() => {
    const saved = readStorage("zine-custom-theme");

    return saved ? parseStorageJson(saved, DEFAULT_CUSTOM_THEME) : DEFAULT_CUSTOM_THEME;
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);

  const [isVaultModalOpen, setIsVaultModalOpen] = useState(false);

  const [previewVaultId, setPreviewVaultId] = useState<string | null>(null);

  const [pluginSearchQuery, setPluginSearchQuery] = useState("");
  const [pluginImportUrl, setPluginImportUrl] = useState("");
  const [isImportingPlugin, setIsImportingPlugin] = useState(false);
  const [isDrawingModalOpen, setIsDrawingModalOpen] = useState(false);
  const selectedNoteRef = useRef<Note | undefined>(undefined);
  const savedSignatures = useRef<Record<string, string>>({});

  const [isPluginBrowserOpen, setIsPluginBrowserOpen] = useState(false);

  // Live community-catalog state (refreshed from obsidianmd/obsidian-releases)
  const [pluginCatalogCount, setPluginCatalogCount] = useState<number | null>(
    null,
  );
  const [pluginCatalogUpdated, setPluginCatalogUpdated] = useState(false);

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(
    () => readStorage("zine-onboarding-complete") !== "true",
  );

  const [isLoading, setIsLoading] = useState(true);

  const [isSectionLoading, setIsSectionLoading] = useState(false);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  const [isExporting, setIsExporting] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    parseStorageJson<UserProfile>(readStorage("zine-user-profile"), {
      name: "Aayush Ate",
      email: "aayushate@gmail.com",
    }),
  );

  const [localAccount, setLocalAccount] = useState<LocalAccount | null>(() => readLocalAccount());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [vaultLocks, setVaultLocks] = useState<Record<string, boolean>>(() => readVaultLocks());
  const [unlockedVaultIds, setUnlockedVaultIds] = useState<string[]>([]);
  const [vaultLockDialog, setVaultLockDialog] = useState<{
    mode: "lock" | "unlock";
    vaultId: string;
  } | null>(null);

  const [aiSettings, setAiSettings] = useState<AISettingsConfig>(() => {
    return parseStorageJson<AISettingsConfig>(
      readStorage(AI_SETTINGS_KEY),
      {
          provider: "ollama",
          geminiKey: "",
          openrouterKey: "",
          ollamaUrl: "http://localhost:11434",
      },
    );
  });

  const [storageConfig, setStorageConfig] = useState<StorageSettings>(() => {
    return parseStorageJson<StorageSettings>(
      readStorage(STORAGE_SETTINGS_KEY),
      {
          mode: "local",
          autoSync: true,
          backupInterval: "daily",
          storagePath: "System app data / vault-store",
      },
    );
  });

  const [securitySettings, setSecuritySettings] = useState({
    encryptionEnabled: false,
    passwordHash: null as string | null,
  });

  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(() => {
      const saved = readStorage(NOTIFICATION_SETTINGS_KEY);
      const permission =
        typeof Notification === "undefined"
          ? "unsupported"
          : Notification.permission;
      return saved
        ? { ...parseStorageJson(saved, {} as NotificationSettings), permission }
        : {
            enabled: false,
            sounds: true,
            permission,
          };
    });

  const [openSettingsPanel, setOpenSettingsPanel] = useState<
    "ai" | "storage" | "notifications" | null
  >("ai");

  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);

  const [vaultRenameDraft, setVaultRenameDraft] = useState("");

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const latestSelectedNoteRef = useRef<Note | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    writeStorage("zine-user-profile", JSON.stringify(userProfile));
  }, [userProfile]);

  const isVaultLocked = (vaultId: string) =>
    Boolean(vaultLocks[vaultId]) && !unlockedVaultIds.includes(vaultId);

  const handleCreateLocalAccount = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }) => {
    const account: LocalAccount = {
      id: `local-${Date.now()}`,
      name,
      email,
      passwordHash: await hashPassword(password),
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    saveLocalAccount(account);
    setLocalAccount(account);
    setUserProfile({ name, email });
    setIsAuthenticated(true);
    showToast("Local account created");
  };

  const handleLocalLogin = async (password: string) => {
    if (!localAccount || !(await verifyPassword(password, localAccount.passwordHash))) {
      throw new Error("That password does not match this local account.");
    }
    const updatedAccount = {
      ...localAccount,
      lastLoginAt: new Date().toISOString(),
    };
    saveLocalAccount(updatedAccount);
    setLocalAccount(updatedAccount);
    setUserProfile({ name: updatedAccount.name, email: updatedAccount.email });
    setUnlockedVaultIds([]);
    setIsAuthenticated(true);
    showToast("Workspace unlocked");
  };

  const handleSignOut = () => {
    setIsAuthenticated(false);
    setUnlockedVaultIds([]);
    setVaultLockDialog(null);
    setSelectedNoteId("");
    setActiveSection("account");
  };

  const handleResetLocalAccount = () => {
    clearLocalAccount();
    setLocalAccount(null);
    setUnlockedVaultIds([]);
    setVaultLockDialog(null);
    setIsAuthenticated(false);
    showToast("Login reset — create a new local account");
  };

  const handleSaveProfile = (name: string, email: string) => {
    const nextProfile = { name: name.trim() || userProfile.name, email: email.trim() || userProfile.email };
    setUserProfile(nextProfile);
    if (localAccount) {
      const nextAccount = { ...localAccount, ...nextProfile };
      setLocalAccount(nextAccount);
      saveLocalAccount(nextAccount);
    }
    showToast("Profile updated");
  };

  useEffect(() => {
    let cancelled = false;
    const splashTimeout = window.setTimeout(() => {
      if (!cancelled) setIsLoading(false);
    }, 8000);

    (async () => {
      // Show the welcome loading screen for at least a short moment.
      const minSplashMs = 900;
      const startedAt = Date.now();
      // Detect if running in Electron
      const isElectron = !!(window as any).electron?.invoke;
      try {
        let notesList: Note[] = [];
        let vaultList: Vault[] = [];

        // Packaged Electron uses the OS app-data vault store; no localhost server required.
        if (isElectron) {
          try {
            vaultList = await listVaultsLocal();
            notesList = await listVaultNotesLocal();
            
            if (vaultList.length === 0) {
              // Create default local vault for first run
              const defaultVault = await createVaultLocal({
                name: "Local Vault",
                description: "Your local notes vault",
              });
              vaultList = [defaultVault];
            }
          } catch (fileError) {
            console.error("File-based vault loading failed:", fileError);
            // Fall back to localStorage
            vaultList = await listVaultsLocal();
            notesList = await listVaultNotesLocal();
          }
        } else {
          // For web app, use API
          try {
            notesList = await listVaultNotes();
            vaultList = await listVaultsApi();
          } catch {
            // Fallback for older server process: keep notes usable with local vault.
            const localVault: Vault = {
              id: "vault-local",
              name: "Local Vault",
              description: "Notes stored as markdown files in /vault.",
              createdAt: "Local",
              icon: "folder",
            };
            vaultList = [localVault];
          }
        }
        if (cancelled) return;
        setVaults(vaultList);
        let loaded = notesList;
        const initialVaultId = vaultList[0]?.id ?? "vault-local";
        setSelectedVaultId(initialVaultId);
        if (cancelled) return;

        // One-time migration: move old localStorage notes into /vault/*.md
        const migratedFlag = readStorage("zine-vault-migrated");
        const legacyRaw = readStorage("zine-notes");
        if (!migratedFlag && legacyRaw) {
          try {
            const legacyNotes = JSON.parse(legacyRaw) as Note[];
            const existingIds = new Set(loaded.map((n) => n.id));
            const toMigrate = Array.isArray(legacyNotes)
              ? legacyNotes.filter((n) => n?.id && !existingIds.has(n.id))
              : [];

            if (toMigrate.length > 0) {
              showToast(`Importing ${toMigrate.length} legacy notes...`, "info");
              await Promise.all(
                toMigrate.map((n) =>
                  saveNote({
                    ...n,
                    vaultId: n.vaultId || initialVaultId,
                  } as Note),
                ),
              );
              loaded = await (isElectron ? listVaultNotesLocal() : listVaultNotes());
            }

            writeStorage("zine-vault-migrated", "true");
          } catch (e) {
            // If parsing fails or any error during migration, proceed with existing notes.
            console.error("Migration error:", e);
            loaded = await (isElectron ? listVaultNotesLocal() : listVaultNotes());
          }
        }

        const deduped = dedupeNotesById(loaded);
        deduped.forEach((note) => {
          savedSignatures.current[note.id] = noteSignature(note);
        });
        setNotes(deduped);
        const first = vaultLocks[initialVaultId]
          ? undefined
          : deduped.find((n) => n.vaultId === initialVaultId) ?? deduped[0];
        setSelectedNoteId(first?.id ?? "");

        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, minSplashMs - elapsed);
        if (remaining) await new Promise((r) => setTimeout(r, remaining));
        setIsLoading(false);
      } catch (e) {
        console.error(e);
        showToast("Vault server not reachable", "error");
        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, minSplashMs - elapsed);
        if (remaining) await new Promise((r) => setTimeout(r, remaining));
        setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(splashTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();

        setIsSearchModalOpen(true);
      }

      if (e.key === "Escape") {
        setIsSearchModalOpen(false);
      }

      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();

        setIsSidebarOpen((prev) => !prev);
      }

      if ((e.metaKey || e.ctrlKey) && e.key === "p") {
        e.preventDefault();

        handlePrint();
      }

      if ((e.metaKey || e.ctrlKey) && e.key === "n") {
        e.preventDefault();

        handleNewNote();
      }

      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        const note = selectedNoteRef.current;
        if (note) {
          saveNote(note)
            .then(() => showToast("Saved"))
            .catch(() => showToast("Failed to save", "error"));
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    writeStorage("zine-plugins", JSON.stringify(plugins));

    writeStorage("zine-theme", theme);

    writeStorage(
      "zine-custom-theme",
      JSON.stringify(customThemeConfig),
    );

    // Remove all theme classes

    const themeClasses = [
      "dark",
      "catppuccin",
      "carbon",
      "vercel",
      "ghosty",
      "custom",
    ];

    document.documentElement.classList.remove(...themeClasses);

    if (theme !== "light") {
      document.documentElement.classList.add(theme);
    }

    // Apply custom theme variables if active

    if (theme === "custom") {
      const root = document.documentElement;

      root.style.setProperty("--bg", customThemeConfig.colors.bg);

      root.style.setProperty("--paper", customThemeConfig.colors.paper);

      root.style.setProperty("--ink", customThemeConfig.colors.ink);

      root.style.setProperty("--muted", customThemeConfig.colors.muted);

      root.style.setProperty("--accent", customThemeConfig.colors.accent);

      root.style.setProperty("--line", customThemeConfig.colors.line);

      root.style.setProperty(
        "--sidebar-active",
        `${customThemeConfig.colors.accent}15`,
      );

      root.style.setProperty("--font-sans-var", customThemeConfig.fontSans);

      root.style.setProperty("--font-serif-var", customThemeConfig.fontSerif);

      root.style.setProperty("--font-mono-var", customThemeConfig.fontMono);
    } else {
      // Reset custom variables

      const root = document.documentElement;

      root.style.removeProperty("--bg");

      root.style.removeProperty("--paper");

      root.style.removeProperty("--ink");

      root.style.removeProperty("--muted");

      root.style.removeProperty("--accent");

      root.style.removeProperty("--line");

      root.style.removeProperty("--sidebar-active");

      root.style.removeProperty("--font-sans-var");

      root.style.removeProperty("--font-serif-var");

      root.style.removeProperty("--font-mono-var");
    }
  }, [plugins, theme, customThemeConfig]);

  useEffect(() => {
    writeStorage(AI_SETTINGS_KEY, JSON.stringify(aiSettings));
  }, [aiSettings]);

  useEffect(() => {
    writeStorage(STORAGE_SETTINGS_KEY, JSON.stringify(storageConfig));
  }, [storageConfig]);

  useEffect(() => {
    writeStorage(
      NOTIFICATION_SETTINGS_KEY,
      JSON.stringify(notificationSettings),
    );
  }, [notificationSettings]);

  useEffect(() => {
    if (!selectedNoteId) return;
    const note = notes.find((n) => n.id === selectedNoteId);
    if (!note) return;

    // Only write when this note changed. Saving on every `notes` update rewrote
    // the open file whenever any other note was touched.
    const signature = noteSignature(note);
    if (savedSignatures.current[note.id] === signature) return;

    const handle = window.setTimeout(() => {
      savedSignatures.current[note.id] = signature;
      saveNote(note).catch((e) => {
        console.error(e);
        showToast("Failed to save note", "error");
      });
    }, 1000);

    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNoteId, notes]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setIsMoreMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedNote = notes.find((n) => n.id === selectedNoteId);
  selectedNoteRef.current = selectedNote;
  const isExcalidrawEnabled = Boolean(plugins.find((p) => p.id === "excalidraw")?.active);
  const selectedVault = vaults.find((vault) => vault.id === selectedVaultId);
  const selectedVaultIsLocked = isVaultLocked(selectedVaultId);
  const selectedVaultNotes = notes.filter(
    (note) => note.vaultId === selectedVaultId && !note.archived && !selectedVaultIsLocked,
  );
  const readingNotes = selectedVaultNotes.filter((note) => (note.noteType ?? "note") !== "drawing");
  const selectedReadingIndex = readingNotes.findIndex((note) => note.id === selectedNoteId);
  const storageUsageMb = (
    JSON.stringify({ notes, vaults }).length /
    1024 /
    1024
  ).toFixed(1);
  useEffect(() => {
    latestSelectedNoteRef.current = selectedNote ?? null;
  }, [selectedNote]);

  // Best-effort flush when app is backgrounded/closed.
  useEffect(() => {
    const flush = () => {
      const note = latestSelectedNoteRef.current;
      if (!note) return;
      saveNote(note).catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const handleSelectSection = (section: SidebarSection) => {
    setIsSectionLoading(true);

    setActiveSection(section);

    setSelectedNoteId("");

    setTimeout(() => setIsSectionLoading(false), 400);
  };

  const handleSelectNote = (id: string) => {
    setSelectedNoteId(id);
    const note = notes.find((n) => n.id === id);
    setActiveSection((note?.noteType ?? "note") === "drawing" ? "drawings" : "all-notes");
  };

  const handleSelectVault = (vaultId: string) => {
    if (isVaultLocked(vaultId)) {
      setVaultLockDialog({ mode: "unlock", vaultId });
      return;
    }
    setSelectedVaultId(vaultId);
    const firstNoteInVault = notes.find((n) => n.vaultId === vaultId);
    setSelectedNoteId(firstNoteInVault?.id || "");
    setActiveSection("all-notes");
  };

  const handleToggleVaultLock = (vaultId: string) => {
    setVaultLockDialog({ mode: vaultLocks[vaultId] ? "unlock" : "lock", vaultId });
  };

  const handleLockVault = (vaultId: string) => {
    const nextLocks = { ...vaultLocks, [vaultId]: true };
    setVaultLocks(nextLocks);
    saveVaultLocks(nextLocks);
    setUnlockedVaultIds((prev) => prev.filter((id) => id !== vaultId));
    setVaultLockDialog(null);
    if (selectedVaultId === vaultId) {
      setSelectedNoteId("");
      setActiveSection("folders");
    }
    showToast("Vault locked");
  };

  const handleUnlockVault = async (vaultId: string, password: string) => {
    if (!localAccount || !(await verifyPassword(password, localAccount.passwordHash))) {
      throw new Error("That password does not match your local account.");
    }
    setUnlockedVaultIds((prev) => (prev.includes(vaultId) ? prev : [...prev, vaultId]));
    setVaultLockDialog(null);
    setSelectedVaultId(vaultId);
    const firstNoteInVault = notes.find((n) => n.vaultId === vaultId);
    setSelectedNoteId(firstNoteInVault?.id || "");
    setActiveSection("all-notes");
    showToast("Vault unlocked");
  };

  const extractWikiLinks = (content: string): string[] => {
    const matches = Array.from(content.matchAll(/\[\[([^[\]|#]+)(?:\|[^\]]+)?\]\]/g));
    return matches.map((match) => match[1]?.trim()).filter(Boolean) as string[];
  };

  const handleUpdateNote = (updatedNote: Note) => {
    // Extract wiki links from content and update links array
    const wikiLinks = extractWikiLinks(updatedNote.content);
    const allLinks = [...new Set([...updatedNote.links, ...wikiLinks])];
    
    const noteWithLinks = {
      ...updatedNote,
      links: allLinks,
      updatedAt: new Date().toISOString(),
    };

    setNotes((prev) =>
      prev.map((n) => (n.id === noteWithLinks.id ? noteWithLinks : n)),
    );
    sfxSave();
  };

  const handleDeleteNote = (id: string) => {
    const note = notes.find((n) => n.id === id);
    sfxDelete();
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setSelectedNoteId((prev) => (prev === id ? "" : prev));
    deleteNote(id, note?.vaultId).catch((e) => {
      console.error(e);
      showToast("Failed to delete note file", "error");
    });
  };

  const handleTogglePlugin = (id: string) => {
    sfxToggle();
    setPlugins((prev) =>
      prev.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    );
  };

  const handleOnboardingComplete = (intent: "learn" | "write" | "plan" | "build") => {
    writeStorage("zine-onboarding-complete", "true");
    writeStorage("zine-onboarding-intent", intent);
    setIsOnboardingOpen(false);
    showToast(`Workspace ready for ${intent === "learn" ? "research" : intent}.`);
  };

  const handleOnboardingSkip = () => {
    writeStorage("zine-onboarding-complete", "true");
    setIsOnboardingOpen(false);
  };

  const handleInstallPlugin = (plugin: Plugin) => {
    if (!plugins.find((p) => p.id === plugin.id)) {
      setPlugins([...plugins, { ...plugin, active: true }]);
    }

    setIsPluginBrowserOpen(false);
  };

  // Re-read persisted plugin state and pull the live community index so the
  // Plugins section reflects current enable/disable state without a restart.
  const handleRefreshPlugins = () => {
    try {
      const saved = readStorage("zine-plugins");
      const parsed = saved ? (JSON.parse(saved) as unknown) : null;
      if (Array.isArray(parsed)) {
        const savedPlugins = parsed as Plugin[];
        const savedIds = new Set(savedPlugins.map((plugin) => plugin.id));
        setPlugins([
          ...savedPlugins,
          ...INITIAL_PLUGINS.filter((plugin) => !savedIds.has(plugin.id)),
        ]);
      }
    } catch {
      // Corrupt state: keep current list, refresh of the catalog still runs.
    }

    fetchCommunityPluginCatalog().then((result) => {
      if (result.ok) {
        setPluginCatalogCount(result.data.length);
        setPluginCatalogUpdated(true);
        showToast(
          `Plugin index refreshed: ${result.data.length.toLocaleString()} plugins`,
          "info",
        );
      } else if ("error" in result) {
        showToast(`Index refresh failed: ${result.error}`, "error");
      }
    });
  };

  const handleImportPluginFromGithub = async () => {
    if (!pluginImportUrl.trim()) return;
    setIsImportingPlugin(true);
    try {
      const result = await importPluginFromGithubUrl(pluginImportUrl.trim());
      if (!result.ok) {
        showToast("error" in result ? result.error : "Import failed", "error");
        return;
      }
      handleInstallPlugin(result.data);
      setPluginImportUrl("");
      showToast(`Imported plugin: ${result.data.name}`);
    } finally {
      setIsImportingPlugin(false);
    }
  };

  const handleNewVault = async (name: string, description: string) => {
    try {
      const isElectron = !!(window as any).electron?.invoke;
      const created = isElectron
        ? await createVaultLocal({ name, description })
        : await createVaultApi({ name, description });
      setVaults((prev) => [...prev, created]);
      setSelectedVaultId(created.id);
      setActiveSection("all-notes");
      setIsVaultModalOpen(false);
      showToast("Vault created");
    } catch (e) {
      console.error(e);
      const message = e instanceof Error ? e.message : "Failed to create vault";
      showToast(message, "error");
      throw e;
    }
  };

  const handleAddExistingVault = async (payload: {
    folderPath?: string;
    name?: string;
    description?: string;
    files?: Array<{ path: string; content: string }>;
  }) => {
    try {
      let added: Vault | null = null;
      const importFiles = payload.files && payload.files.length > 0;
      const isElectron = !!(window as any).electron?.invoke;

      if (importFiles) {
        try {
          added = isElectron
            ? await importVaultFromFilesLocal({
                name: payload.name,
                description: payload.description,
                files: payload.files,
              })
            : await importVaultFromFilesApi({
                name: payload.name,
                description: payload.description,
                files: payload.files,
              });
        } catch (e) {
          const message = e instanceof Error ? e.message : "";
          const missingImportEndpoint =
            message.includes("Cannot POST /api/vaults/import-files") ||
            message.includes("Request failed (404)");

          // Compatibility fallback: if backend is older and misses import endpoint,
          // import files into the currently selected vault instead of hard failing.
          if (missingImportEndpoint && payload.files?.length) {
            const targetVaultId = selectedVaultId || "vault-local";
            await Promise.all(
              payload.files.map((file, index) => {
                const rel = file.path.replace(/\\/g, "/");
                const fileName = rel.split("/").pop() || `imported-${index + 1}.md`;
                const title = fileName.replace(/\.md$/i, "") || `Imported ${index + 1}`;
                const createFn = isElectron ? createVaultNoteLocal : createVaultNote;
                return createFn({
                  vaultId: targetVaultId,
                  title,
                  content: file.content,
                  tags: ["Imported"],
                }).catch(async () => {
                  // If create fails for any reason, fallback to explicit save call.
                  const fallbackId = `imported-${Date.now()}-${index + 1}`;
                  const saveFn = isElectron ? saveVaultNoteLocal : saveVaultNote;
                  return saveFn({
                    id: fallbackId,
                    vaultId: targetVaultId,
                    title,
                    content: file.content,
                    date: new Date().toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    }),
                    tags: ["Imported"],
                    layoutType: "editorial",
                    links: [],
                  } as Note);
                });
              }),
            );
          } else {
            throw e;
          }
        }
      } else {
        added = isElectron
          ? await addExistingVaultLocal({
              folderPath: payload.folderPath || "",
              name: payload.name,
              description: payload.description,
            })
          : await addExistingVaultApi({
              folderPath: payload.folderPath || "",
              name: payload.name,
              description: payload.description,
            });
      }

      const [nextVaults, nextNotes] = await Promise.all([
        isElectron ? listVaultsLocal() : listVaultsApi(),
        isElectron ? listVaultNotesLocal() : listVaultNotes(),
      ]);
      setVaults(nextVaults);
      setNotes(nextNotes);

      if (added) {
        setSelectedVaultId(added.id);
        const first = nextNotes.find((n) => n.vaultId === added.id);
        setSelectedNoteId(first?.id ?? "");
      } else {
        // Fallback import path (old backend): stay in current vault and select newest note.
        const first = nextNotes.find((n) => n.vaultId === selectedVaultId) ?? nextNotes[0];
        setSelectedNoteId(first?.id ?? "");
      }
      setActiveSection("all-notes");
      setIsVaultModalOpen(false);
      showToast(added ? "Existing vault added" : "Folder notes imported");
    } catch (e) {
      console.error(e);
      const message = e instanceof Error ? e.message : "Failed to add existing vault";
      showToast(message, "error");
      throw e;
    }
  };

  const showToast = (
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    setToast({ message, type });

    // Notion/Obsidian-style micro feedback tied to the toast outcome.
    if (type === "error") sfxError();
    else sfxSuccess();

    setTimeout(() => setToast(null), 3000);
  };

  const handleShare = async () => {
    if (!selectedNote) return;

    const fileName = `${selectedNote.title || "Untitled Note"}`.trim().replace(/\s+/g, "_");
    const md = selectedNote.content || "";
    const mdFile = new File([md], `${fileName}.md`, { type: "text/markdown" });

    try {
      // Prefer sharing an actual markdown file (supported on mobile + some desktop targets).
      const canShareFile =
        typeof navigator !== "undefined" &&
        "canShare" in navigator &&
        (navigator as any).canShare?.({ files: [mdFile] });

      if (navigator.share && canShareFile) {
        await (navigator as any).share({ title: selectedNote.title, files: [mdFile] });

        showToast("Shared markdown file!");
      } else {
        // Fallback: download .md
        const url = URL.createObjectURL(mdFile);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${fileName}.md`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("Downloaded markdown file");
      }
    } catch (err) {
      console.error("Share failed:", err);

      showToast("Failed to share", "error");
    }
  };

  const handlePrint = async () => {
    const prev = viewMode;
    if (viewMode === "edit") {
      setViewMode("preview");
      await new Promise((r) => setTimeout(r, 250));
    }

    // Print the actual preview pane. Electron's renderer has no print preview,
    // so window.print() does nothing there; it goes through the main process.
    document.body.classList.add("is-printing");
    try {
      const invoke = (window as any).electron?.invoke;
      if (invoke) {
        const result = await invoke("print");
        if (result && result.ok === false && result.error) {
          showToast(`Print failed: ${result.error}`, "error");
        }
      } else {
        window.print();
      }
    } finally {
      document.body.classList.remove("is-printing");
      if (prev === "edit") setViewMode(prev);
    }
  };

  const handleExportPDF = async (exportTheme: "light" | "dark") => {
    const noteToExport = latestSelectedNoteRef.current ?? selectedNote;
    if (!noteToExport) return;
    if ((noteToExport.noteType ?? "note") === "drawing") {
      showToast("Use Export in the drawing toolbar to save as PNG/SVG", "info");
      return;
    }

    setIsMoreMenuOpen(false);
    setIsExporting(true);
    const prev = viewMode;
    const exportEl = document.getElementById("zine-export-container");

    try {
      const vaultName = selectedVault?.name || "Local Vault";
      const filename = `${(noteToExport.title || "Untitled Note")
        .replace(/[^\w.-]+/g, "_")
        .replace(/^_+|_+$/g, "") || "Untitled_Note"}_${exportTheme}.pdf`;

      if (prev === "edit") setViewMode("preview");
      document.body.classList.add("is-exporting-pdf");
      document.body.setAttribute("data-print-theme", exportTheme);
      if (exportEl) {
        exportEl.style.visibility = "visible";
        exportEl.style.opacity = "1";
        exportEl.style.display = "block";
        exportEl.style.position = "fixed";
        exportEl.style.left = "0";
        exportEl.style.top = "0";
        exportEl.style.zIndex = "1";
        exportEl.setAttribute("data-print-theme", exportTheme);
      }

      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      await new Promise((r) => setTimeout(r, 500));

      const result = await exportNoteToPdfFast({
        elementId: "zine-export-container",
        note: noteToExport,
        vaultName,
        filename,
        theme: exportTheme,
      });

      if (result.cancelled) {
        showToast("PDF export cancelled");
      } else {
        showToast(result.path ? `PDF saved to ${result.path}` : "PDF exported (math & images included)");
      }
    } catch (err) {
      console.error("PDF Export failed:", err);
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      showToast(`Export failed: ${errorMessage}`, "error");
    } finally {
      document.body.classList.remove("is-exporting-pdf");
      document.body.removeAttribute("data-print-theme");
      if (exportEl) {
        exportEl.style.visibility = "hidden";
        exportEl.style.opacity = "0";
        exportEl.style.display = "";
        exportEl.style.position = "";
        exportEl.style.left = "";
        exportEl.style.top = "";
        exportEl.style.zIndex = "-1";
        exportEl.removeAttribute("data-print-theme");
      }
      setIsExporting(false);
      if (prev === "edit") setViewMode(prev);
    }
  };

  const handleExportHtml = async (exportTheme: "light" | "dark") => {
    if (!selectedNote) return;
    setIsMoreMenuOpen(false);

    try {
      downloadNoteAsHtml({
        elementId: "zine-export-container",
        note: selectedNote,
        vaultName: selectedVault?.name || "Local Vault",
        exportTheme,
      });
      showToast("HTML exported as a clean, portable note snapshot.");
    } catch (err) {
      console.error("HTML Export failed:", err);
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      showToast(`HTML export failed: ${errorMessage}`, "error");
    }
  };

  const handleNewNote = () => {
    (async () => {
      try {
        const created = await createNote({
          vaultId: selectedVaultId,
          title: "Untitled Note",
          content: "# Untitled Note\n\nStart writing...",
          tags: [],
          layoutType: "editorial",
          links: [],
        });

        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
        setActiveSection("all-notes");
        sfxNew();
      } catch (e) {
        console.error(e);
        showToast("Failed to create note", "error");
      }
    })();
  };

  const handleCreatePeriodicNote = (period: "daily" | "weekly" | "monthly") => {
    const now = new Date();
    const title = period === "daily"
      ? `Daily note — ${now.toLocaleDateString()}`
      : period === "weekly"
        ? `Weekly review — ${now.toLocaleDateString()}`
        : `Monthly review — ${now.toLocaleDateString()}`;
    const template = period === "daily"
      ? `# ${title}\n\n## Focus\n\n## Notes\n\n## Next step\n- [ ] `
      : `# ${title}\n\n## Wins\n\n## Open loops\n\n## Next steps\n- [ ] `;

    (async () => {
      try {
        const created = await createNote({ vaultId: selectedVaultId, title, content: template, tags: [period, "Draft"], layoutType: "editorial", links: [] });
        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
        setActiveSection("all-notes");
        showToast(`${period[0].toUpperCase()}${period.slice(1)} note created`);
      } catch (error) {
        console.error(error);
        showToast(`Failed to create ${period} note`, "error");
      }
    })();
  };

  const handleNewDrawing = () => {
    if (!isExcalidrawEnabled) {
      showToast("Enable Excalidraw in Plugins first", "info");
      setActiveSection("plugins");
      return;
    }
    setIsDrawingModalOpen(true);
  };

  const handleDrawingCreateConfirm = (opts: { title: string; linkToNoteId: string | null }) => {
    setIsDrawingModalOpen(false);
    (async () => {
      try {
        const created = await createNote({
          vaultId: selectedVaultId,
          title: opts.title,
          content: JSON.stringify(
            {
              type: "excalidraw",
              version: 2,
              linkedNoteId: opts.linkToNoteId,
              elements: [],
              appState: {
                viewBackgroundColor: theme === "light" ? "#F2F0EA" : "#1e1e1e",
                zenModeEnabled: false,
                viewModeEnabled: false,
              },
              files: {},
            },
            null,
            2,
          ),
          tags: ["Drawing"],
          layoutType: "minimal",
          links: opts.linkToNoteId ? [opts.linkToNoteId] : [],
          noteType: "drawing",
          linkedNoteId: opts.linkToNoteId,
        });

        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
        setActiveSection("drawings");
        sfxNew();
        showToast(
          opts.linkToNoteId
            ? "Canvas created — drawing will embed into linked note on save"
            : "Standalone canvas created",
        );
      } catch (e) {
        console.error(e);
        showToast("Failed to create drawing", "error");
      }
    })();
  };

  const handleEmbedDrawingPreview = (drawingNote: Note, pngDataUrl: string) => {
    const linkId = drawingNote.linkedNoteId;
    if (!linkId) return;

    setNotes((prev) => {
      const linked = prev.find((n) => n.id === linkId);
      if (!linked) return prev;

      const updated = {
        ...linked,
        content: upsertDrawingEmbedInNote(
          linked,
          drawingNote.title,
          drawingNote.id,
          pngDataUrl,
        ),
        updatedAt: new Date().toISOString(),
      };
      saveNote(updated).catch((e) => console.error("Embed save failed:", e));
      return prev.map((n) => (n.id === updated.id ? updated : n));
    });
  };

  const handleSidebarNew = () => {
    if (activeSection === "drawings") handleNewDrawing();
    else handleNewNote();
  };

  const handleArchiveNote = (id: string) => {
    const existing = notes.find((n) => n.id === id);
    if (!existing) return;
    const archived = {
      ...existing,
      archived: true,
      updatedAt: new Date().toISOString(),
    };
    setNotes((prev) => prev.map((n) => (n.id === id ? archived : n)));
    if (selectedNoteId === id) {
      setSelectedNoteId("");
    }
    saveNote(archived).catch((e) => {
      console.error(e);
      showToast("Failed to archive note", "error");
    });
    showToast("Note archived");
  };

  const handleDeleteVault = async (vaultId: string) => {
    const vault = vaults.find((v) => v.id === vaultId);
    if (!vault) return;

    if (!confirm(`Delete vault "${vault.name}" and all its notes?`)) return;

    try {
      const isElectron = !!(window as any).electron?.invoke;
      await (isElectron ? deleteVaultLocal(vaultId) : deleteVaultApi(vaultId));
      setVaults((prev) => prev.filter((v) => v.id !== vaultId));
      setNotes((prev) => prev.filter((n) => n.vaultId !== vaultId));
      if (selectedVaultId === vaultId) {
        const nextVault = vaults.find((v) => v.id !== vaultId);
        const nextSelectedVaultId = nextVault?.id ?? "vault-local";
        setSelectedVaultId(nextSelectedVaultId);
        const first = nextVault ? notes.find((n) => n.vaultId === nextVault.id) ?? notes[0] : notes[0];
        setSelectedNoteId(first?.id ?? "");
        setActiveSection("all-notes");
      }
      if (previewVaultId === vaultId) setPreviewVaultId(null);
      showToast(`Vault "${vault.name}" deleted`);
    } catch (e) {
      console.error(e);
      showToast("Failed to delete vault", "error");
    }
  };

  const handleStartVaultRename = (vault: Vault) => {
    setEditingVaultId(vault.id);
    setVaultRenameDraft(vault.name);
  };

  const handleRenameVault = async (vault: Vault) => {
    const nextName = vaultRenameDraft.trim();
    if (!nextName) {
      showToast("Vault name cannot be empty", "error");
      return;
    }

    try {
      const isElectron = !!(window as any).electron?.invoke;
      const updated = await (isElectron
        ? renameVaultLocal(vault.id, { name: nextName, description: vault.description })
        : renameVaultApi(vault.id, { name: nextName, description: vault.description }));
      setVaults((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditingVaultId(null);
      setVaultRenameDraft("");
      showToast("Vault renamed");
    } catch (error) {
      console.error(error);
      showToast("Failed to rename vault", "error");
    }
  };

  const handleSaveWorkspaceSettings = () => {
    showToast("Workspace settings saved");
  };

  const handleResetDefaults = () => {
    setTheme("light");
    setCustomThemeConfig(DEFAULT_CUSTOM_THEME);
    setStorageConfig({
      mode: "local",
      autoSync: true,
      backupInterval: "daily",
      storagePath: "System app data / vault-store",
    });
    setAiSettings({
      provider: "ollama",
      geminiKey: "",
      openrouterKey: "",
      ollamaUrl: "http://localhost:11434",
    });
    setNotificationSettings((prev) => ({ ...prev, enabled: false }));
    showToast("Workspace defaults restored");
  };

  const handleToggleNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotificationSettings((prev) => ({
        ...prev,
        enabled: false,
        permission: "unsupported",
      }));
      showToast("Browser notifications are not supported here", "error");
      return;
    }

    if (!notificationSettings.enabled) {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();

      if (permission !== "granted") {
        setNotificationSettings((prev) => ({
          ...prev,
          enabled: false,
          permission,
        }));
        showToast("Notification permission was not granted", "error");
        return;
      }

      setNotificationSettings((prev) => ({
        ...prev,
        enabled: true,
        permission,
      }));
      new Notification("zine-ob notifications enabled", {
        body: "You will now receive note and workspace alerts.",
      });
      showToast("Notifications enabled");
      return;
    }

    setNotificationSettings((prev) => ({
      ...prev,
      enabled: false,
      permission:
        typeof Notification === "undefined"
          ? "unsupported"
          : Notification.permission,
    }));
    showToast("Notifications disabled");
  };

  const handleSendTestNotification = () => {
    if (
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      showToast("Enable notifications first", "error");
      return;
    }

    new Notification("zine-ob test notification", {
      body: `Vault sync is set to ${storageConfig.mode} mode.`,
    });
    showToast("Test notification sent");
  };

  // FIX: handleCreateDocumentation now has its own properly closed async IIFE
  const handleCreateDocumentation = () => {
    (async () => {
      try {
        const created = await createNote({
          vaultId: selectedVaultId,
          title: "Support Documentation",
          content: `# Support Documentation

## Getting Started
Welcome to Zine - your personal knowledge management system.

## Features
- **Rich Text Editing**: Support for markdown with live preview
- **Drawing Support**: Create and manage diagrams
- **Plugin System**: Extend functionality with community plugins
- **Vault Management**: Organize notes in multiple vaults
- **Export Options**: Export to PDF, HTML and more

## Keyboard Shortcuts
- \`Cmd/Ctrl + K\`: Open search
- \`Cmd/Ctrl + \\\\\`: Toggle sidebar
- \`Cmd/Ctrl + P\`: Print current note

## Need Help?
- Check the Settings section for configuration options
- Browse the Plugin Manager for additional features
- Use the search function to quickly find notes

## Tips
- Use tags to organize your notes
- Create vaults for different projects or topics
- Enable plugins to enhance your workflow
- Use split view for editing and previewing simultaneously

Happy note-taking!`,
          tags: ["Support", "Documentation"],
          layoutType: "editorial",
          links: [],
        });
        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
        setActiveSection("all-notes");
        showToast("Documentation note created");
      } catch (e) {
        console.error(e);
        showToast("Failed to create documentation", "error");
      }
    })();
  }; 

  const renderMainContent = () => {
    if (activeSection === "all-notes" && !selectedNote) {
      const recentNotesSource =
        selectedVaultNotes.filter((note) => (note.noteType ?? "note") !== "drawing")
          .length > 0
          ? selectedVaultNotes
          : notes.filter((note) => !note.archived);

      const recentNotes = recentNotesSource
        .filter((note) => (note.noteType ?? "note") !== "drawing")
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.date).getTime() -
            new Date(a.updatedAt || a.date).getTime(),
        )
        .slice(0, 8);

      return (
        <div className="flex-1 p-8 bg-bg overflow-y-auto no-scrollbar">
          <div className="max-w-6xl mx-auto space-y-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-serif font-bold">Recent Notes</h1>
                <p className="text-muted mt-2">
                  {selectedVault?.name
                    ? `Fresh snippets from ${selectedVault.name}.`
                    : "Your latest thoughts and ideas from across your vaults."}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center bg-muted/20 rounded-lg p-1">
                  <button
                    onClick={() => setGraphViewMode('cards')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      graphViewMode === 'cards'
                        ? 'bg-accent text-white'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Cards
                  </button>
                  <button
                    onClick={() => setGraphViewMode('graph')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                      graphViewMode === 'graph'
                        ? 'bg-accent text-white'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Graph
                  </button>
                </div>
                <button onClick={handleNewNote} className="primary-button px-6 py-2">
                  <Plus size={14} /> New Note
                </button>
              </div>
            </header>

            {graphViewMode === 'graph' ? (
              <div className="h-[600px] bg-paper rounded-2xl border border-line overflow-hidden">
                <GraphView
                  notes={recentNotesSource.filter((n) => !n.archived)}
                  onSelectNote={handleSelectNote}
                />
              </div>
            ) : (
              <>
                <section className="bg-paper rounded-3xl border border-line p-10 md:p-14 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-muted mb-4">
                    Welcome Screen
                  </p>
                  <h2 className="text-5xl md:text-7xl font-serif font-bold leading-none">
                    Welcome back,
                    <br />
                    {userProfile.name}
                  </h2>
                  <p className="text-muted text-lg mt-6 max-w-2xl mx-auto">
                    Scroll, explore, and keep building your vault. Recent notes stay
                    up top, graph connections stay in view, and your workspace keeps
                    the same editorial look.
                  </p>
                </section>

                <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 auto-rows-[220px]">
                  {recentNotes.map((note, index) => {
                    const vault = vaults.find((item) => item.id === note.vaultId);
                    return (
                      <motion.button
                        key={note.id}
                        type="button"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        whileHover={{ y: -4 }}
                        onClick={() => handleSelectNote(note.id)}
                        className={`group text-left ${
                          index === 0 ? "md:col-span-2 xl:col-span-2" : ""
                        }`}
                      >
                        <div className="bg-paper border border-line rounded-3xl p-6 h-full flex flex-col transition-all group-hover:shadow-lg group-hover:border-accent/50 relative overflow-hidden">
                          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(79,70,229,0.10),transparent_35%)] opacity-70" />
                          <div className="relative flex items-start justify-between mb-4">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-xl text-ink truncate group-hover:text-accent transition-colors">
                                {note.title}
                              </h3>
                              <p className="text-xs text-muted mt-1">
                                {vault?.name || "Unknown Vault"}
                              </p>
                            </div>
                          </div>

                          <div className="relative flex-1 min-h-[4rem]">
                            <p className="text-sm text-muted leading-relaxed line-clamp-5">
                              {note.content
                                .replace(/^#+\s*/gm, "")
                                .replace(/\*\*(.*?)\*\*/g, "$1")
                                .replace(/\*(.*?)\*/g, "$1")
                                .replace(/`(.*?)`/g, "$1")
                                .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
                                .replace(/\s+/g, " ")
                                .slice(0, index === 0 ? 220 : 140)}
                              ...
                            </p>
                          </div>

                          <div className="relative flex items-center justify-between mt-4 pt-4 border-t border-line">
                            <div className="flex items-center gap-2 flex-wrap">
                              {note.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-1 bg-accent/10 text-accent text-xs rounded-full"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                            <p className="text-xs text-muted">{note.date}</p>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </section>
              </>
            )}
          </div>
        </div>
      );
    }

    if (activeSection === "folders") {
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-4xl mx-auto">
            <header className="mb-12">
              <h1 className="text-4xl font-serif font-bold mb-2">
                Folders & Vaults
              </h1>

              <p className="text-muted">
                Organize your life manuals and tech notes into distinct
                collections.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {vaults.map((vault) => (
                <motion.div
                  key={vault.id}
                  whileHover={{ y: -4 }}
                  onClick={() => handleSelectVault(vault.id)}
                  className="bg-paper p-6 rounded-2xl border border-line shadow-sm cursor-pointer group"
                >
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-bg transition-colors">
                      <Folder size={24} />
                    </div>

                    <div>
                      {editingVaultId === vault.id ? (
                        <input
                          type="text"
                          value={vaultRenameDraft}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => setVaultRenameDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              handleRenameVault(vault);
                            }
                            if (event.key === "Escape") {
                              setEditingVaultId(null);
                              setVaultRenameDraft("");
                            }
                          }}
                          className="font-bold text-lg bg-transparent border-b border-accent/40 outline-none focus:border-accent"
                          autoFocus
                        />
                      ) : (
                        <h3 className="font-bold text-lg">{vault.name}</h3>
                      )}

                      <p className="text-[10px] uppercase tracking-widest text-muted font-bold">
                        {notes.filter((n) => n.vaultId === vault.id).length}{" "}
                        Documents
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-6 pt-4 border-t border-line/50">
                    <p className="text-[10px] text-muted font-mono uppercase tracking-tighter">
                      Created: {vault.createdAt}
                    </p>

                    <div className="flex items-center gap-4">
                      {editingVaultId === vault.id ? (
                        <>
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRenameVault(vault);
                            }}
                            className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline"
                          >
                            Save
                          </button>
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setEditingVaultId(null);
                              setVaultRenameDraft("");
                            }}
                            className="text-[10px] font-bold uppercase tracking-widest text-muted hover:underline"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            handleStartVaultRename(vault);
                          }}
                          className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline"
                        >
                          Rename
                        </button>
                      )}

                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          handleToggleVaultLock(vault.id);
                        }}
                        className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline flex items-center gap-1"
                      >
                        <LockKeyhole size={12} />
                        {vaultLocks[vault.id] ? "Unlock" : "Lock"}
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();

                          setPreviewVaultId(vault.id);
                        }}
                        className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline flex items-center gap-1"
                      >
                        System Preview
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}

              <button
                onClick={() => setIsVaultModalOpen(true)}
                className="border-2 border-dashed border-line rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-muted hover:border-accent hover:text-accent transition-all group"
              >
                <div className="w-10 h-10 rounded-full bg-bg flex items-center justify-center group-hover:bg-accent/10">
                  <Plus size={20} />
                </div>

                <span className="font-bold text-sm uppercase tracking-widest">
                  Create New Vault
                </span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "drawings") {
      const vaultDrawings = selectedVaultNotes.filter(
        (note) => (note.noteType ?? "note") === "drawing",
      );

      if (!selectedNote || (selectedNote.noteType ?? "note") !== "drawing") {
        return (
          <div className="flex-1 p-12 bg-bg overflow-y-auto">
            <div className="max-w-5xl mx-auto">
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h1 className="text-4xl font-serif font-bold mb-2">Drawings</h1>
                  <p className="text-muted">
                    Infinite canvas with Excalidraw — pan, zoom, and sketch like Figma.
                  </p>
                </div>
                <button onClick={handleNewDrawing} className="primary-button px-6 py-2">
                  <Plus size={14} /> New Drawing
                </button>
              </header>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {vaultDrawings.map((drawing) => (
                  <div
                    key={drawing.id}
                    className="text-left bg-paper border border-line rounded-2xl p-5 hover:border-accent/50 transition-all group"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectNote(drawing.id)}
                      className="w-full text-left"
                    >
                      <h3 className="font-semibold truncate">{drawing.title}</h3>
                      <p className="text-xs text-muted mt-1">Excalidraw canvas</p>
                    </button>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectNote(drawing.id)}
                        className="px-3 py-1.5 rounded-lg bg-accent text-bg text-[10px] font-bold uppercase tracking-wider"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm("Delete this canvas from the vault?")) {
                            handleDeleteNote(drawing.id);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-[10px] font-bold uppercase tracking-wider hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {vaultDrawings.length === 0 && (
                <p className="text-muted text-sm mt-8">No drawings yet. Create one to start sketching.</p>
              )}
            </div>
          </div>
        );
      }

      if (!isExcalidrawEnabled) {
        return (
          <div className="flex-1 p-12 flex items-center justify-center">
            <div className="text-center max-w-md">
              <p className="text-muted mb-4">Enable the Excalidraw plugin to use the drawing toolbar and infinite canvas.</p>
              <button type="button" onClick={() => setActiveSection("plugins")} className="primary-button px-6">
                Open Plugins
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          <React.Suspense fallback={<div className="flex-1 flex items-center justify-center text-muted">Loading canvas...</div>}>
            <ExcalidrawDrawing
              note={selectedNote}
              onUpdate={handleUpdateNote}
              theme={theme === "light" ? "light" : "dark"}
              linkedNoteId={selectedNote.linkedNoteId}
              onEmbedPreview={(url) => handleEmbedDrawingPreview(selectedNote, url)}
              onDelete={() => handleDeleteNote(selectedNote.id)}
            />
          </React.Suspense>
        </div>
      );
    }

    if (activeSection === "graph") {
      return (
        <div className="flex-1 flex flex-col bg-bg overflow-hidden">
          <header className="px-8 py-6 border-b border-line">
            <h1 className="text-2xl font-serif font-bold mb-1">
              Graph View
            </h1>
            <p className="text-sm text-muted">
              Interactive node graph showing connections between your notes. Drag nodes to rearrange, click to open.
            </p>
          </header>
          <div className="flex-1 p-4 overflow-hidden">
            <GraphView
              notes={selectedVaultNotes.length > 0 ? selectedVaultNotes : notes}
              onSelectNote={handleSelectNote}
            />
          </div>
        </div>
      );
    }

    if (activeSection === "plugins") {
      const filteredPlugins = plugins.filter(
        (p) =>
          p.name.toLowerCase().includes(pluginSearchQuery.toLowerCase()) ||
          p.description
            .toLowerCase()
            .includes(pluginSearchQuery.toLowerCase()) ||
          p.author.toLowerCase().includes(pluginSearchQuery.toLowerCase()),
      );

      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-5xl mx-auto">
            <header className="mb-12 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-4xl font-serif font-bold mb-2">
                    Community Plugins
                  </h1>
                  {pluginCatalogUpdated && (
                    <span className="mb-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-bold uppercase tracking-widest">
                      Index updated
                    </span>
                  )}
                </div>

                <p className="text-muted">
                  Extend your workspace with community-built tools.
                  {pluginCatalogCount !== null &&
                    ` Obsidian index: ${pluginCatalogCount.toLocaleString()} plugins.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  />

                  <input
                    type="text"
                    placeholder="Search plugins..."
                    value={pluginSearchQuery}
                    onChange={(e) => setPluginSearchQuery(e.target.value)}
                    className="bg-paper border border-line rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-accent w-64"
                  />
                </div>

                <input
                  type="text"
                  placeholder="GitHub plugin repo URL..."
                  value={pluginImportUrl}
                  onChange={(e) => setPluginImportUrl(e.target.value)}
                  className="bg-paper border border-line rounded-xl px-4 py-2 text-sm outline-none focus:border-accent w-72"
                />

                <button
                  onClick={handleImportPluginFromGithub}
                  disabled={isImportingPlugin || !pluginImportUrl.trim()}
                  className="primary-button px-4 py-2 disabled:opacity-50"
                >
                  {isImportingPlugin ? "Importing..." : "Import from GitHub"}
                </button>

                <button
                  onClick={() => setIsPluginBrowserOpen(true)}
                  className="primary-button px-6"
                >
                  Browse More
                </button>

                <button
                  type="button"
                  onClick={handleRefreshPlugins}
                  title="Re-read plugin state and refresh the community index"
                  className="px-4 py-2 rounded-lg border border-line bg-paper text-sm font-medium text-muted hover:text-ink hover:border-accent/40 transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw size={14} />
                  Refresh
                </button>
              </div>
            </header>

            {(plugins.some((plugin) => plugin.active && (plugin.id === "calendar" || plugin.id === "periodic-notes")) || plugins.some((plugin) => plugin.active && plugin.id === "periodic-notes")) && (
              <div className="mb-8 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-paper p-4">
                <span className="mr-2 text-xs font-bold uppercase tracking-widest text-muted">Quick actions</span>
                {plugins.some((plugin) => plugin.active && (plugin.id === "calendar" || plugin.id === "periodic-notes")) && <button type="button" onClick={() => handleCreatePeriodicNote("daily")} className="rounded-xl bg-bg px-4 py-2 text-xs font-bold hover:bg-accent/10">Create daily note</button>}
                {plugins.some((plugin) => plugin.active && plugin.id === "periodic-notes") && <><button type="button" onClick={() => handleCreatePeriodicNote("weekly")} className="rounded-xl bg-bg px-4 py-2 text-xs font-bold hover:bg-accent/10">Weekly review</button><button type="button" onClick={() => handleCreatePeriodicNote("monthly")} className="rounded-xl bg-bg px-4 py-2 text-xs font-bold hover:bg-accent/10">Monthly review</button></>}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPlugins.map((plugin) => {
                const capability = getPluginCapability(plugin);
                return (
                <div
                  key={plugin.id}
                  className="bg-paper p-6 rounded-2xl border border-line shadow-sm flex flex-col"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
                      <Puzzle size={20} />
                    </div>

                    <div className="flex flex-col items-end">
                      <div
                        className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-widest ${plugin.active ? "bg-emerald-100 text-emerald-700" : "bg-muted/10 text-muted"}`}
                      >
                        {plugin.active ? "Active" : "Disabled"}
                      </div>

                      <span className="text-[9px] text-muted mt-1 font-mono">
                        {plugin.downloads} downloads
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold mb-1">{plugin.name}</h3>

                  <p className="text-[10px] text-muted mb-2 font-mono uppercase tracking-tighter">
                    By {plugin.author}
                  </p>

                  <p className="text-xs text-muted mb-6 leading-relaxed flex-1">
                    {plugin.description}
                    <span className="mt-3 block border-t border-line pt-3 text-[11px] text-ink/70">{capability.label}: {capability.description}</span>
                  </p>

                  <button
                    onClick={() => handleTogglePlugin(plugin.id)}
                    className={`w-full py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${plugin.active ? "bg-muted/10 text-muted hover:bg-muted/20" : "bg-accent text-bg hover:bg-accent/90"}`}
                  >
                    {plugin.active ? "Disable" : "Enable"}
                  </button>
                </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "shared") {
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-4xl mx-auto">
            <header className="mb-10">
              <h1 className="text-4xl font-serif font-bold mb-2">Shared Vaults</h1>
              <p className="text-muted">Import vault folders from your system file system.</p>
            </header>
            <div className="bg-paper rounded-3xl border border-line p-10">
              <div className="text-center space-y-6">
                <div className="w-24 h-24 rounded-full bg-accent/10 flex items-center justify-center text-accent mx-auto mb-6">
                  <Folder size={48} />
                </div>
                <h3 className="text-xl font-serif font-bold mb-2">System Import</h3>
                <p className="text-muted mb-6">
                  Import vault folders from your local file system. This feature allows you to bring in existing Obsidian vaults or other note collections.
                </p>
                <div className="space-y-3">
                  <div className="bg-muted/10 rounded-lg p-4">
                    <p className="text-sm text-muted">
                      <strong>Note:</strong> System import functionality is not built into this web version.
                      This would require desktop application access to your local file system.
                    </p>
                  </div>
                  <button
                    className="primary-button px-8 py-3"
                    onClick={() => setIsVaultModalOpen(true)}
                  >
                    <Plus size={16} className="mr-2" />
                    Import Existing Vault Folder
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "archived") {
      const archivedNotes = notes.filter((n) => n.archived);
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-4xl mx-auto">
            <header className="mb-10">
              <h1 className="text-4xl font-serif font-bold mb-2">Archived Files</h1>
              <p className="text-muted">Restore archived notes whenever you need them again.</p>
            </header>
            {archivedNotes.length === 0 ? (
              <div className="bg-paper rounded-3xl border border-line p-10 text-muted">
                No archived files yet.
              </div>
            ) : (
              <div className="space-y-4">
                {archivedNotes.map((note) => (
                  <motion.div
                    key={note.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-paper border border-line rounded-xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <h3 className="font-semibold text-ink">{note.title}</h3>
                      <p className="text-sm text-muted">Archived on {note.updatedAt}</p>
                    </div>
                    <button
                      onClick={() => {
                        const restored = {
                          ...note,
                          archived: false,
                          updatedAt: new Date().toISOString(),
                        };
                        setNotes((prev) => prev.map((n) => (n.id === note.id ? restored : n)));
                        saveNote(restored).catch((e) => {
                          console.error(e);
                          showToast("Failed to restore note", "error");
                        });
                        showToast("Note restored");
                      }}
                      className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors"
                    >
                      Restore
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (activeSection === "settings") {
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-3xl mx-auto">
            <header className="mb-12">
              <h1 className="text-4xl font-serif font-bold mb-2">Settings</h1>

              <p className="text-muted">
                Configure your workspace and preferences.
              </p>
            </header>

            <div className="space-y-8">
              <section>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-muted mb-4">
                  Appearance & Themes
                </h3>

                <ThemeSettings
                  currentTheme={theme}
                  onThemeChange={setTheme}
                  customConfig={customThemeConfig}
                  onCustomConfigChange={setCustomThemeConfig}
                  onImportTheme={async (url) => {
                    const result = await importThemeFromGithubUrl(url, customThemeConfig);
                    if (!result.ok) {
                      showToast("error" in result ? result.error : "Import failed", "error");
                      return false;
                    }
                    setCustomThemeConfig(result.data);
                    setTheme("custom");
                    showToast("Theme imported from GitHub");
                    return true;
                  }}
                />
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-muted mb-4">
                  AI & Search
                </h3>

                <div className="bg-paper rounded-2xl border border-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSettingsPanel((prev) =>
                        prev === "ai" ? null : "ai",
                      )
                    }
                    className="w-full p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Search size={18} className="text-muted" />
                      <span className="text-sm font-medium">
                        AI Provider
                      </span>
                    </div>
                    <span className="text-xs text-muted">
                      {aiSettings.provider === "ollama"
                        ? "Ollama"
                        : aiSettings.provider === "openrouter"
                          ? "OpenRouter"
                          : "Gemini"}
                    </span>
                  </button>

                  {openSettingsPanel === "ai" && (
                    <div className="p-5 space-y-5 bg-bg/30">
                      <div className="flex flex-wrap gap-2">
                        {(["ollama", "gemini", "openrouter"] as const).map(
                          (provider) => (
                            <button
                              key={provider}
                              onClick={() =>
                                setAiSettings((prev) => ({
                                  ...prev,
                                  provider,
                                }))
                              }
                              className={`px-3 py-2 rounded-full text-[11px] font-bold uppercase tracking-widest transition-colors ${
                                aiSettings.provider === provider
                                  ? "bg-accent text-white"
                                  : "bg-paper border border-line text-muted hover:text-ink"
                              }`}
                            >
                              {provider}
                            </button>
                          ),
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="text-sm text-muted">
                          <span className="block mb-2 font-medium text-ink">
                            Ollama URL
                          </span>
                          <input
                            type="text"
                            value={aiSettings.ollamaUrl}
                            onChange={(event) =>
                              setAiSettings((prev) => ({
                                ...prev,
                                ollamaUrl: event.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                            placeholder="http://localhost:11434"
                          />
                        </label>

                        <label className="text-sm text-muted">
                          <span className="block mb-2 font-medium text-ink">
                            Gemini API Key
                          </span>
                          <input
                            type="password"
                            value={aiSettings.geminiKey}
                            onChange={(event) =>
                              setAiSettings((prev) => ({
                                ...prev,
                                geminiKey: event.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                            placeholder="AIza..."
                          />
                        </label>

                        <label className="text-sm text-muted md:col-span-2">
                          <span className="block mb-2 font-medium text-ink">
                            OpenRouter API Key
                          </span>
                          <input
                            type="password"
                            value={aiSettings.openrouterKey}
                            onChange={(event) =>
                              setAiSettings((prev) => ({
                                ...prev,
                                openrouterKey: event.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                            placeholder="sk-or-v1-..."
                          />
                        </label>
                      </div>

                      <p className="text-xs text-muted">
                        Default search stays file-first. In the search overlay,
                        press Cmd+A to switch into AI mode.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-muted mb-4">
                  Workspace
                </h3>

                <div className="bg-paper rounded-2xl border border-line overflow-hidden">
                  <div className="p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors cursor-pointer">
                    <div className="flex items-center gap-3">
                      <Globe size={18} className="text-muted" />

                      <span className="text-sm font-medium">
                        Runtime
                      </span>
                    </div>

                    <span className="text-xs text-muted">Offline desktop app</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenSettingsPanel((prev) =>
                        prev === "storage" ? null : "storage",
                      )
                    }
                    className="w-full p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Database size={18} className="text-muted" />

                      <span className="text-sm font-medium">
                        Storage & Backups
                      </span>
                    </div>

                    <span className="text-xs text-muted">
                      {vaults.length} Vaults • {notes.length} Notes • {storageUsageMb}MB
                    </span>
                  </button>

                  {openSettingsPanel === "storage" && (
                    <div className="p-5 border-b border-line bg-bg/30 space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="text-sm text-muted">
                          <span className="block mb-2 font-medium text-ink">
                            Storage Mode
                          </span>
                          <select
                            value={storageConfig.mode}
                            onChange={(event) =>
                              setStorageConfig((prev) => ({
                                ...prev,
                                mode: event.target.value as StorageSettings["mode"],
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                          >
                            <option value="local">Local only</option>
                            <option value="git">Git backup</option>
                            <option value="manual">Manual export</option>
                          </select>
                        </label>

                        <label className="text-sm text-muted">
                          <span className="block mb-2 font-medium text-ink">
                            Backup Interval
                          </span>
                          <select
                            value={storageConfig.backupInterval}
                            onChange={(event) =>
                              setStorageConfig((prev) => ({
                                ...prev,
                                backupInterval:
                                  event.target.value as StorageSettings["backupInterval"],
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                          >
                            <option value="off">Off</option>
                            <option value="hourly">Hourly</option>
                            <option value="daily">Daily</option>
                          </select>
                        </label>

                        <label className="text-sm text-muted md:col-span-2">
                          <span className="block mb-2 font-medium text-ink">
                            Storage Path Label
                          </span>
                          <input
                            type="text"
                            value={storageConfig.storagePath}
                            onChange={(event) =>
                              setStorageConfig((prev) => ({
                                ...prev,
                                storagePath: event.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none focus:border-accent"
                            placeholder="/vault + /vaults"
                          />
                        </label>
                      </div>

                      <label className="flex items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3">
                        <span className="text-sm font-medium text-ink">
                          Auto-save local changes
                        </span>
                        <input
                          type="checkbox"
                          checked={storageConfig.autoSync}
                          onChange={(event) =>
                            setStorageConfig((prev) => ({
                              ...prev,
                              autoSync: event.target.checked,
                            }))
                          }
                        />
                      </label>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
                            Indexed Vaults
                          </p>
                          <p className="text-xl font-bold mt-2">{vaults.length}</p>
                        </div>
                        <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
                            Indexed Notes
                          </p>
                          <p className="text-xl font-bold mt-2">{notes.length}</p>
                        </div>
                        <div className="rounded-2xl border border-line bg-paper px-4 py-3">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
                            Storage Used
                          </p>
                          <p className="text-xl font-bold mt-2">{storageUsageMb}MB</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-4 flex items-center justify-between hover:bg-bg transition-colors cursor-pointer">
                    <div className="flex items-center gap-3">
                      <Shield size={18} className="text-muted" />

                      <span className="text-sm font-medium">
                        Privacy & Security
                      </span>
                    </div>

                      <span className="text-xs text-muted">Local access lock</span>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-muted mb-4">
                  Preferences
                </h3>

                <div className="bg-paper rounded-2xl border border-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSettingsPanel((prev) =>
                        prev === "notifications" ? null : "notifications",
                      )
                    }
                    className="w-full p-4 flex items-center justify-between hover:bg-bg transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Bell size={18} className="text-muted" />

                      <span className="text-sm font-medium">Notifications</span>
                    </div>

                    <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                      notificationSettings.enabled
                        ? 'bg-accent text-white'
                        : 'bg-muted text-muted'
                    }`}>
                      {notificationSettings.enabled ? 'Enabled' : 'Disabled'}
                    </div>
                  </button>

                  {openSettingsPanel === "notifications" && (
                    <div className="p-5 border-t border-line bg-bg/30 space-y-4">
                      <div className="flex items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-ink">
                            Desktop alerts
                          </p>
                          <p className="text-xs text-muted mt-1">
                            Permission: {notificationSettings.permission}
                          </p>
                        </div>
                        <button
                          onClick={handleToggleNotifications}
                          className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest ${
                            notificationSettings.enabled
                              ? "bg-muted/10 text-muted"
                              : "bg-accent text-white"
                          }`}
                        >
                          {notificationSettings.enabled ? "Disable" : "Enable"}
                        </button>
                      </div>

                      <label className="flex items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3">
                        <span className="text-sm font-medium text-ink">
                          Notification sounds
                        </span>
                        <input
                          type="checkbox"
                          checked={notificationSettings.sounds}
                          onChange={(event) =>
                            setNotificationSettings((prev) => ({
                              ...prev,
                              sounds: event.target.checked,
                            }))
                          }
                        />
                      </label>

                      <button
                        onClick={handleSendTestNotification}
                        className="primary-button px-5 py-2"
                      >
                        Send Test Notification
                      </button>
                    </div>
                  )}
                </div>
              </section>

              <div className="pt-8 flex justify-end gap-4">
                <button onClick={handleResetDefaults} className="px-6 py-2 text-sm font-bold uppercase tracking-widest text-muted hover:text-ink transition-colors">
                  Reset Defaults
                </button>

                <button
                  onClick={handleSaveWorkspaceSettings}
                  className="primary-button px-8 py-2"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "account") {
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-2xl mx-auto">
            <header className="mb-12 text-center">
              <div className="w-32 h-32 rounded-full bg-accent/10 flex items-center justify-center text-accent mx-auto mb-6 border-4 border-paper shadow-xl">
                <UserCircle size={64} />
              </div>

              <h1 className="text-4xl font-serif font-bold mb-2">
                {userProfile.name}
              </h1>

              <p className="text-muted font-mono">{userProfile.email}</p>
            </header>

            <div className="grid grid-cols-1 gap-6 mb-12">
              <div className="bg-paper p-6 rounded-2xl border border-line shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted mb-4">
                  Statistics
                </h3>

                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted">Total Notes</span>

                    <span className="text-sm font-bold">{notes.length}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted">Total Vaults</span>

                    <span className="text-sm font-bold">{vaults.length}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted">
                      Plugins Installed
                    </span>

                    <span className="text-sm font-bold">{plugins.length}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-paper rounded-2xl border border-line overflow-hidden">
              <div
                onClick={() => setIsProfileModalOpen(true)}
                className="p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <UserCircle size={18} className="text-muted" />

                  <span className="text-sm font-medium">Edit Profile</span>
                </div>

                <ExternalLink size={14} className="text-muted" />
              </div>

              <div
                onClick={() => setIsSecurityModalOpen(true)}
                className="p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Lock size={18} className="text-muted" />

                  <span className="text-sm font-medium">
                    Local Access Lock
                  </span>
                </div>

                <ExternalLink size={14} className="text-muted" />
              </div>

              <div className="p-4 flex items-center justify-between border-b border-line hover:bg-bg transition-colors cursor-pointer">
                <div className="flex items-center gap-3">
                  <Github size={18} className="text-muted" />

                  <span className="text-sm font-medium">GitHub Profile</span>
                </div>

                <ExternalLink size={14} className="text-muted" />
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full p-4 flex items-center justify-between text-red-500 hover:bg-red-50 transition-colors"
              >
                <span className="text-sm font-medium">Lock & Sign Out</span>
                <LockKeyhole size={17} />
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "support") {
      return (
        <div className="flex-1 p-12 bg-bg overflow-y-auto">
          <div className="max-w-2xl mx-auto">
            <header className="mb-12">
              <h1 className="text-4xl font-serif font-bold mb-2">
                Help & Support
              </h1>

              <p className="text-muted">
                Get assistance and learn more about zine-ob.
              </p>
            </header>

            <div className="space-y-6">
              <div className="bg-paper p-8 rounded-3xl border border-line shadow-sm">
                <h2 className="text-2xl font-serif font-bold mb-4">
                  Inspiration
                </h2>

                <p className="text-muted leading-relaxed mb-6">
                  zine-ob is deeply inspired by the visual language of{" "}
                  <span className="text-ink font-bold">Dan Hollick's</span>{" "}
                  interface theories and the powerful extensibility of{" "}
                  <span className="text-ink font-bold">Obsidian</span>. Our goal
                  is to bridge the gap between technical documentation and
                  beautiful editorial design.
                </p>

                <div className="flex gap-4">
                  <a
                    href="mailto:aayushate@gmail.com"
                    className="primary-button px-6 py-2"
                  >
                    Contact Support
                  </a>

                  <button
                    onClick={handleCreateDocumentation}
                    className="primary-button px-6 py-2"
                  >
                    Create Documentation
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-paper p-6 rounded-2xl border border-line shadow-sm">
                  <h3 className="font-bold mb-2">Keyboard Shortcuts</h3>

                  <ul className="text-xs text-muted space-y-2">
                    <li className="flex justify-between">
                      <span>Search</span>{" "}
                      <kbd className="bg-bg px-1 rounded border border-line">
                        ⌘K
                      </kbd>
                    </li>

                    <li className="flex justify-between">
                      <span>New Note</span>{" "}
                      <kbd className="bg-bg px-1 rounded border border-line">
                        ⌘N
                      </kbd>
                    </li>

                    <li className="flex justify-between">
                      <span>Toggle Sidebar</span>{" "}
                      <kbd className="bg-bg px-1 rounded border border-line">
                        ⌘\
                      </kbd>
                    </li>
                  </ul>
                </div>

                <div className="bg-paper p-6 rounded-2xl border border-line shadow-sm">
                  <h3 className="font-bold mb-2">Open Source</h3>

                  <p className="text-xs text-muted mb-4">
                    Contribute to the project or report issues on GitHub.
                  </p>

                  <a
                    href="https://github.com/aayushate"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-accent uppercase tracking-widest hover:underline flex items-center gap-2"
                  >
                    <Github size={14} />
                    GitHub Profile
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (selectedNote && (selectedNote.noteType ?? "note") === "drawing") {
      if (!isExcalidrawEnabled) {
        return (
          <div className="flex-1 p-12 flex items-center justify-center text-muted">
            Enable Excalidraw in Plugins to edit this drawing.
          </div>
        );
      }
      return (
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          <React.Suspense fallback={<div className="flex-1 flex items-center justify-center text-muted">Loading canvas...</div>}>
            <ExcalidrawDrawing
              note={selectedNote}
              onUpdate={handleUpdateNote}
              theme={theme === "light" ? "light" : "dark"}
              linkedNoteId={selectedNote.linkedNoteId}
              onEmbedPreview={(url) => handleEmbedDrawingPreview(selectedNote, url)}
              onDelete={() => handleDeleteNote(selectedNote.id)}
            />
          </React.Suspense>
        </div>
      );
    }

    return (
      <div id="zine-panes" className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {selectedNote ? (
          <>
            {/* Keep panes mounted to avoid heavy remount lag on toggles */}
            <div
              className={[
                "zine-print-hide h-full border-r border-line bg-paper",
                viewMode === "preview" ? "hidden" : "block",
                viewMode === "both" ? "w-full md:w-1/2" : "w-full",
              ].join(" ")}
            >
              <NoteEditor
                note={selectedNote}
                onUpdate={handleUpdateNote}
                plugins={plugins}
              />
            </div>

            <div
              id="zine-preview-container"
              ref={previewContainerRef}
              onDoubleClick={() => setViewMode("edit")}
              className={[
                "cartesian-preview-pane h-full overflow-y-auto bg-paper",
                viewMode === "edit" ? "hidden" : "block",
                viewMode === "both" ? "w-full md:w-1/2" : "w-full",
              ].join(" ")}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedNote.id}
                  className="min-h-full"
                  initial={{ opacity: 0, x: 26, rotateY: -2 }}
                  animate={{ opacity: 1, x: 0, rotateY: 0 }}
                  exit={{ opacity: 0, x: -26, rotateY: 2 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ZineLayout
                    note={selectedNote}
                    plugins={plugins}
                    notes={notes}
                    pageIndex={Math.max(0, selectedReadingIndex)}
                    pageCount={readingNotes.length}
                    onPreviousPage={selectedReadingIndex > 0 ? () => handleSelectNote(readingNotes[selectedReadingIndex - 1].id) : undefined}
                    onNextPage={selectedReadingIndex >= 0 && selectedReadingIndex < readingNotes.length - 1 ? () => handleSelectNote(readingNotes[selectedReadingIndex + 1].id) : undefined}
                    onShare={handleShare}
                    onExport={() => handleExportPDF(theme === "dark" ? "dark" : "light")}
                    onPrint={handlePrint}
                    containerRef={previewContainerRef}
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted italic">
            Select a document to begin
          </div>
        )}
      </div>
    );
  };

  const activeSectionLabel =
    activeSection === "all-notes"
      ? "All Notes"
      : activeSection === "graph"
        ? "Graph View"
      : activeSection.charAt(0).toUpperCase() + activeSection.slice(1);
  const showSplash = isLoading && notes.length === 0 && vaults.length === 0;

  return (
    <div className="cartesian-app flex h-screen w-full overflow-hidden bg-bg text-ink">
      <AnimatePresence>
        {showSplash && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-bg flex flex-col items-center justify-center"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-24 h-24 rounded-3xl bg-accent/10 flex items-center justify-center text-accent mb-8"
            >
              <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />
            </motion.div>

            <h1 className="text-2xl font-serif font-bold tracking-widest text-ink">
              zine-ob
            </h1>

            <p className="text-xs text-muted mt-4 uppercase tracking-[0.4em]">
              Life Manuals
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[300]"
          >
            <div
              className={`px-6 py-3 rounded-full shadow-2xl border flex items-center gap-3 ${
                toast.type === "error"
                  ? "bg-red-500 border-red-600 text-white"
                  : toast.type === "info"
                    ? "bg-accent border-accent text-white"
                    : "bg-ink border-ink text-bg"
              }`}
            >
              <div className="text-sm font-bold uppercase tracking-widest">
                {toast.message}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isExporting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-ink/40 backdrop-blur-sm flex items-center justify-center"
          >
            <div className="bg-paper p-8 rounded-3xl shadow-2xl border border-line flex flex-col items-center gap-4">
              <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />

              <p className="text-sm font-bold uppercase tracking-widest text-ink">
                Generating PDF...
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left Sidebar: Library */}

      <motion.div
        initial={false}
        animate={{
          width: isSidebarOpen ? 256 : 0,
          opacity: isSidebarOpen ? 1 : 0,
        }}
        className="cartesian-library h-full bg-bg border-r border-line flex flex-col overflow-hidden shrink-0"
      >
        <Archive
          notes={notes}
          vaults={vaults}
          selectedVaultId={selectedVaultId}
          selectedNoteId={selectedNoteId}
          activeSection={activeSection}
          onSelectVault={handleSelectVault}
          onSelectNote={handleSelectNote}
          onSelectSection={handleSelectSection}
          onNewNote={handleSidebarNew}
          onDeleteNote={handleDeleteNote}
          onArchiveNote={handleArchiveNote}
          onDeleteVault={handleDeleteVault}
          onPreviewVault={setPreviewVaultId}
        />
      </motion.div>

      {/* Main Content Area */}

      <div id="zine-main" className="flex-1 flex flex-col h-full overflow-hidden relative">
        <AnimatePresence>
          {isSectionLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 bg-bg/60 backdrop-blur-[2px] flex items-center justify-center"
            >
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Navigation Bar */}

        <header className="cartesian-topbar h-14 border-b border-line flex items-center justify-between px-6 bg-paper shrink-0 relative z-[40]">
          <div className="flex items-center gap-4 flex-1">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-bg rounded-lg text-muted hover:text-ink transition-colors"
              title="Toggle Sidebar (⌘\)"
            >
              <Folder size={18} />
            </button>

            <div className="w-px h-4 bg-line" />

            {activeSection === "all-notes" && selectedNote ? (
              <input
                type="text"
                value={selectedNote.title}
                onChange={(e) =>
                  handleUpdateNote({ ...selectedNote, title: e.target.value })
                }
                className="text-sm font-semibold text-ink bg-transparent border-none outline-none focus:ring-2 focus:ring-accent/20 rounded px-1 w-full max-w-md"
                placeholder="Untitled Note"
              />
            ) : (
              <h2 className="text-sm font-semibold text-ink">
                {activeSectionLabel}
              </h2>
            )}

            <div className="text-xs text-muted shrink-0 flex items-center gap-1">
              <button
                onClick={() => setActiveSection("folders")}
                className="hover:text-ink transition-colors"
              >
                Library
              </button>
              <span>/</span>
              {activeSection === "all-notes" && selectedVault ? (
                <button
                  onClick={() => setActiveSection("all-notes")}
                  className="hover:text-ink transition-colors"
                >
                  {selectedVault.name}
                </button>
              ) : activeSection === "all-notes" ? (
                <button
                  onClick={() => setActiveSection("all-notes")}
                  className="hover:text-ink transition-colors"
                >
                  Notes
                </button>
              ) : (
                <button
                  onClick={() => setActiveSection(activeSection)}
                  className="hover:text-ink transition-colors"
                >
                  {activeSectionLabel}
                </button>
              )}
            </div>
          </div>

          {activeSection === "all-notes" && (
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrint}
                className="p-2 hover:bg-bg rounded-lg text-muted hover:text-ink transition-colors"
                title="Print (⌘P)"
              >
                <Printer size={18} />
              </button>

              <div className="flex items-center bg-muted/20 rounded-lg border border-line/50 p-1 gap-1">
                <button
                  onClick={() => { sfxToggle(); setViewMode("edit"); }}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                    viewMode === "edit"
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink hover:bg-sidebar-active"
                  }`}
                >
                  <Edit2 size={14} />
                  <span className="hidden sm:inline">Write</span>
                </button>

                <button
                  onClick={() => { sfxToggle(); setViewMode("preview"); }}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                    viewMode === "preview"
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink hover:bg-sidebar-active"
                  }`}
                >
                  <Eye size={14} />
                  <span className="hidden sm:inline">Read</span>
                </button>

                <button
                  onClick={() => { sfxToggle(); setViewMode("both"); }}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                    viewMode === "both"
                      ? "bg-accent text-white shadow-sm"
                      : "text-muted hover:text-ink hover:bg-sidebar-active"
                  }`}
                >
                  <Columns size={14} />
                  <span className="hidden sm:inline">Split</span>
                </button>
              </div>

              <div className="w-px h-6 bg-line mx-2" />

              <button
                onClick={() => setIsSearchModalOpen(true)}
                className="p-2 text-muted hover:text-ink transition-colors"
              >
                <Search size={18} />
              </button>

              <div className="relative" ref={moreMenuRef}>
                <button
                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                  className={`p-2 transition-colors ${isMoreMenuOpen ? "text-accent" : "text-muted hover:text-ink"}`}
                >
                  <MoreVertical size={18} />
                </button>

                <AnimatePresence>
                  {isMoreMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-56 bg-paper border border-line rounded-xl shadow-xl z-50 overflow-hidden"
                    >
                      <div className="p-2 space-y-1">
                        <button
                          onClick={() => {
                            sfxTheme();
                            setTheme(theme === "light" ? "dark" : "light");
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          {theme === "light" ? (
                            <Moon size={16} />
                          ) : (
                            <Sun size={16} />
                          )}

                          <span>
                            {theme === "light" ? "Dark Mode" : "Light Mode"}
                          </span>
                        </button>

                        <div className="h-px bg-line my-1" />

                        <button
                          onClick={() =>
                            handleExportPDF(theme === "dark" ? "dark" : "light")
                          }
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export PDF (Match Theme)</span>
                        </button>

                        <button
                          onClick={() =>
                            handleExportHtml(theme === "dark" ? "dark" : "light")
                          }
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export HTML (Match Theme)</span>
                        </button>

                        <button
                          onClick={() => handleExportPDF("light")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export PDF (Light)</span>
                        </button>

                        <button
                          onClick={() => handleExportHtml("light")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export HTML (Light)</span>
                        </button>

                        <button
                          onClick={() => handleExportPDF("dark")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export PDF (Dark)</span>
                        </button>

                        <button
                          onClick={() => handleExportHtml("dark")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export HTML (Dark)</span>
                        </button>

                        <div className="h-px bg-line my-1" />

                        <button
                          onClick={() => setActiveSection("plugins")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Puzzle size={16} />

                          <span>Plugin Manager</span>
                        </button>

                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "Are you sure you want to delete this note?",
                              )
                            ) {
                              const toDelete = selectedNoteId;
                              setNotes((prev) => prev.filter((n) => n.id !== toDelete));
                              setSelectedNoteId("");
                              setIsMoreMenuOpen(false);
                              const noteToDelete = notes.find(
                                (n) => n.id === toDelete,
                              );
                              deleteNote(
                                toDelete,
                                noteToDelete?.vaultId,
                              ).catch((e) => {
                                console.error(e);
                                showToast("Failed to delete note", "error");
                              });
                            }
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={16} />

                          <span>Delete Note</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </header>

        {/* Dynamic Main Content */}

        {renderMainContent()}
      </div>

      {/* Modals */}

      <AnimatePresence>
        {isSearchModalOpen && (
          <SearchModal
            isOpen={isSearchModalOpen}
            onClose={() => setIsSearchModalOpen(false)}
            notes={notes}
            onSelectNote={(id) => {
              setSelectedNoteId(id);

              setActiveSection("all-notes");
            }}
            onNavigateToSettings={() => setActiveSection("settings")}
            aiSettings={aiSettings}
            onUpdateAiSettings={setAiSettings}
          />
        )}

        {isVaultModalOpen && (
          <VaultModal
            isOpen={isVaultModalOpen}
            onClose={() => setIsVaultModalOpen(false)}
            onCreate={handleNewVault}
            onAddExisting={handleAddExistingVault}
          />
        )}

        {previewVaultId && (
          <SystemPreviewModal
            isOpen={!!previewVaultId}
            onClose={() => setPreviewVaultId(null)}
            vault={vaults.find((v) => v.id === previewVaultId)!}
            notes={notes.filter((n) => n.vaultId === previewVaultId)}
          />
        )}
      </AnimatePresence>

      <DrawingCreateModal
        isOpen={isDrawingModalOpen}
        onClose={() => setIsDrawingModalOpen(false)}
        notes={notes.filter((n) => n.vaultId === selectedVaultId)}
        onConfirm={handleDrawingCreateConfirm}
      />

      <PluginBrowser
        isOpen={isPluginBrowserOpen}
        onClose={() => setIsPluginBrowserOpen(false)}
        onInstall={handleInstallPlugin}
        installedPlugins={plugins}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        onComplete={handleOnboardingComplete}
        onSkip={handleOnboardingSkip}
      />

      {/* Hidden Export Container */}

      {selectedNote && (selectedNote.noteType ?? "note") !== "drawing" && (
        <div
          id="zine-export-container"
          aria-hidden="true"
          className="fixed left-0 top-0 w-[794px] pointer-events-none bg-paper overflow-visible opacity-0"
          style={{ zIndex: -1, minHeight: "100px", visibility: "hidden" }}
        >
          <ZineLayout note={selectedNote} plugins={plugins} notes={notes} isStatic={true} />
        </div>
      )}

      <SecurityModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        initialEncryptionEnabled={securitySettings.encryptionEnabled}
        hasSavedPassword={Boolean(securitySettings.passwordHash)}
        onSave={async (password, encryptionEnabled) => {
          try {
            let nextHash = securitySettings.passwordHash;
            if (password.trim()) {
              nextHash = await hashPassword(password);
            }

            if (encryptionEnabled && !nextHash) {
              throw new Error("Set a password to enable the local access lock");
            }

            const next = {
              encryptionEnabled,
              passwordHash: encryptionEnabled ? nextHash : null,
            };
            setSecuritySettings(next);
            showToast(encryptionEnabled ? "Local access lock enabled" : "Local access lock disabled");
          } catch (e) {
            console.error(e);
            const message = e instanceof Error ? e.message : "Failed to update security";
            showToast(message, "error");
            throw new Error(message);
          }
        }}
      />

      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialName={userProfile.name}
        initialEmail={userProfile.email}
        onSave={handleSaveProfile}
      />

      <LocalAccountGate
        account={localAccount}
        isOpen={!isAuthenticated}
        defaultName={userProfile.name}
        defaultEmail={userProfile.email}
        onCreate={handleCreateLocalAccount}
        onLogin={handleLocalLogin}
        onReset={handleResetLocalAccount}
      />

      {vaultLockDialog && (
        <VaultLockModal
          isOpen={Boolean(vaultLockDialog)}
          mode={vaultLockDialog.mode}
          vaultName={vaults.find((vault) => vault.id === vaultLockDialog.vaultId)?.name || "Vault"}
          onClose={() => setVaultLockDialog(null)}
          onLock={() => handleLockVault(vaultLockDialog.vaultId)}
          onUnlock={(password) => handleUnlockVault(vaultLockDialog.vaultId, password)}
        />
      )}
    </div>
  );
}
