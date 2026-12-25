import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

import {
  Note,
  Vault,
  SidebarSection,
  INITIAL_PLUGINS,
  Plugin,
  AISettingsConfig,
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


import { LocalAccountGate } from "./components/LocalAccountGate";
import { VaultLockModal } from "./components/VaultLockModal";

import {
  adopt,
  closeVault,
  createVault,
  createVaultNote,
  describe,
  fileText,
  listFiles,
  listVaults,
  noteId,
  openVault,
  renameVault,
  renameVaultNote,
  saveVaultNote,
  trashVaultNote,
} from "./lib/vaultStorage";
import { ask, errorText, fullName, openUrl, saveFile } from "./lib/desktop";
import { exportHtml, exportPdf, printNote, type ExportOptions, type ExportTheme } from "./lib/exportNote";
import { ExportDialog } from "./components/ExportDialog";
import { readable } from "./lib/theme";
import { readField, setField, splitFrontmatter } from "./lib/frontmatter";
import { excerpt, noteFinder, noteTasks, type NoteTask } from "./lib/obsidian";
import {
  fetchCommunityPluginCatalog,
  importPluginFromGithubUrl,
  importThemeFromGithubUrl,
} from "./lib/githubImport";

import { buildDrawingContent, parseDrawingMeta, upsertDrawingEmbedInNote } from "./lib/drawingEmbed";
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
import { EmptyIllustration } from "./components/EmptyIllustration";
import {
  isSfxEnabled,
  setSfxEnabled,
  sfxDelete,
  sfxError,
  sfxNew,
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
  Volume2,
  RefreshCw,
  Check,
  Network,
} from "lucide-react";

import { motion, AnimatePresence } from "motion/react";

const AI_SETTINGS_KEY = "zine-ai-settings";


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



const DEFAULT_CUSTOM_THEME: ThemeConfig = {
  type: "custom",
  fontSans: "Inter",
  fontSerif: "Newsreader",
  fontMono: "JetBrains Mono",
  colors: {
    bg: "#F2F0EA",
    paper: "#FFFFFF",
    ink: "#1A1A1A",
    muted: "#5a6472",
    accent: "#4F46E5",
    line: "#E2E8F0",
  },
};

const NO_FILES: string[] = [];
const isDrawing = (note: Note) => note.noteType === "drawing";

/** Renames the file, so it commits when you finish rather than on every key. */
const TitleInput: React.FC<{ note: Note; onRename: (title: string) => void }> = ({ note, onRename }) => {
  const [title, setTitle] = useState(note.title);
  useEffect(() => setTitle(note.title), [note.title]);
  return (
    <input
      type="text"
      aria-label="Note title"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={() => {
        if (!title.trim()) setTitle(note.title);
        else if (title.trim() !== note.title) onRename(title.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setTitle(note.title);
      }}
      className="text-sm font-semibold text-ink bg-transparent rounded px-1 min-w-0 flex-1 max-w-md truncate"
    />
  );
};

export default function App() {
  const [vaults, setVaults] = useState<Vault[]>([]);

  const [notes, setNotes] = useState<Note[]>([]);
  const [attachments, setAttachments] = useState<Record<string, string[]>>({});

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
    useState<string>(() => readStorage("zine-vault") ?? "");

  const [selectedNoteId, setSelectedNoteId] = useState<string>("");

  const [viewMode, setViewMode] = useState<"edit" | "preview" | "both">("preview");
  const [graphViewMode, setGraphViewMode] = useState<"cards" | "graph">("cards");

  const [theme, setTheme] = useState<ThemeType>(() => {
    const saved = readStorage("zine-theme");

    return (saved as ThemeType) || "dark";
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
  const notesRef = useRef<Note[]>(notes);
  notesRef.current = notes;
  /** The text each note had when it was last read from or written to disk. */
  const saved = useRef(new Map<string, string>());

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


  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [isLockSetupOpen, setIsLockSetupOpen] = useState(false);
  const [soundsOn, setSoundsOn] = useState(isSfxEnabled);

  const [isExporting, setIsExporting] = useState(false);
  const [accent, setAccent] = useState(() => localStorage.getItem("zine-accent") ?? "");
  const [exportFormat, setExportFormat] = useState<"pdf" | "html" | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    parseStorageJson<UserProfile>(readStorage("zine-user-profile"), {
      name: "",
      email: "",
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

  const [openSettingsPanel, setOpenSettingsPanel] = useState<"ai" | "storage" | null>("ai");

  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);

  const [vaultRenameDraft, setVaultRenameDraft] = useState("");

  const previewContainerRef = useRef<HTMLDivElement>(null);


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
    setIsLockSetupOpen(false);
    showToast("Password lock is on");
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
    showToast("Password lock removed");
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
    if (!userProfile.name) {
      fullName().then((name) => setUserProfile((prev) => ({ ...prev, name: prev.name || name })), () => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Write every unsaved note. False if any could not be written. */
  const flush = useCallback(async () => {
    const dirty = notesRef.current.filter((note) => saved.current.get(note.id) !== note.content);
    const results = await Promise.all(
      dirty.map(async (note) => {
        saved.current.set(note.id, note.content);
        try {
          const { file, conflict } = await saveVaultNote(note);
          const current = notesRef.current.find((item) => item.id === note.id);
          // Typed since: leave the block in place, and the next save keeps that text too.
          if (conflict && current?.content === note.content) {
            const disk = adopt(file);
            saved.current.set(disk.id, disk.content);
            setNotes((prev) => prev.map((item) => (item.id === disk.id ? disk : item)));
            showToast(`"${note.title}" was changed in another app. Your version is in "${conflict}"`, "info", 9000);
            void refreshRef.current();
          }
          return true;
        } catch (error) {
          if (saved.current.get(note.id) === note.content) saved.current.delete(note.id);
          showToast(`Not saved: ${errorText(error)}`, "error", 9000);
          return false;
        }
      }),
    );
    return results.every(Boolean);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Re-read the vaults, keeping anything typed that is not on disk yet. */
  const refresh = useCallback(async () => {
    await flush();
    const before = new Set(notesRef.current);
    const [nextVaults, listing] = await Promise.all([listVaults(), listFiles()]);
    const current = new Map(notesRef.current.map((note) => [note.id, note]));
    const busy = (note: Note) => !before.has(note) || saved.current.get(note.id) !== note.content;

    const next = listing.files.map((file) => {
      const id = noteId(file);
      const note = current.get(id);
      current.delete(id);
      if (note && busy(note)) return note;
      const fresh = adopt(file);
      saved.current.set(id, fresh.content);
      return note?.content === fileText(file) ? note : fresh;
    });
    for (const note of current.values()) if (busy(note)) next.push(note);

    const images: Record<string, string[]> = {};
    for (const { vaultId, path } of listing.attachments) (images[vaultId] ??= []).push(path);
    setNotes(next);
    setVaults(nextVaults);
    setAttachments((prev) => (JSON.stringify(prev) === JSON.stringify(images) ? prev : images));
    if (listing.problems.length) {
      console.warn(listing.problems.join("\n"));
      showToast(listing.problems.length === 1 ? listing.problems[0] : `${listing.problems.length} files could not be read. ${listing.problems[0]}`, "error", 9000);
    }
    return { vaults: nextVaults, notes: next };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);
  const refreshRef = useRef<() => Promise<unknown>>(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    refresh()
      .then(({ vaults }) => {
        setSelectedVaultId((id) => (vaults.some((vault) => vault.id === id) ? id : (vaults[0]?.id ?? "")));
      })
      .catch((error) => showToast(errorText(error), "error", 9000))
      .finally(() => setIsLoading(false));

    // Pick up edits made in Obsidian, Finder or git whenever Zine comes forward.
    const onFocus = () => void refresh().catch((error) => showToast(errorText(error), "error"));
    const onBlur = () => void flush();
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);

    const closing = getCurrentWindow().onCloseRequested(async (event) => {
      window.dispatchEvent(new Event("zine-flush"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (await flush()) return;
      const leave = await ask("Some notes are not saved", "Zine could not write your latest changes to disk.", "Quit without saving");
      if (!leave) event.preventDefault();
    });
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      void closing.then((stop) => stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedVaultId) writeStorage("zine-vault", selectedVaultId);
  }, [selectedVaultId]);

  // Links leave the app through the system browser, never inside this window.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a[href]");
      const href = link?.getAttribute("href") ?? "";
      if (event.defaultPrevented || !/^[a-z][\w+.-]*:/i.test(href)) return;
      event.preventDefault();
      openUrl(href).catch((error) => showToast(errorText(error), "error"));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (localAccount && !isAuthenticated) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsSearchModalOpen(false);
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const actions: Record<string, () => void> = {
        k: () => setIsSearchModalOpen(true),
        o: () => setIsSearchModalOpen(true),
        n: handleNewNote,
        p: handlePrint,
        ",": () => handleSelectSection("settings"),
        e: () => setViewMode(viewMode === "edit" ? "preview" : "edit"),
        s: () => void flush().then((ok) => ok && showToast("Saved")),
        "\\": () => setIsSidebarOpen((prev) => !prev),
      };
      const action = actions[e.key];
      if (!action) return;
      e.preventDefault();
      action();
    };
    const openSettings = () => handleSelectSection("settings");
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("zine-settings", openSettings);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("zine-settings", openSettings);
    };
  });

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
      "freehand",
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

      root.style.setProperty("--accent-hover", `color-mix(in srgb, ${customThemeConfig.colors.accent} 85%, black)`);
      root.style.setProperty("--accent-text", readable(customThemeConfig.colors.accent, customThemeConfig.colors.bg));
      root.style.setProperty("--sidebar-active", `color-mix(in srgb, ${customThemeConfig.colors.accent} 18%, transparent)`);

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

      root.style.removeProperty("--accent-hover");

      root.style.removeProperty("--accent-text");

      root.style.removeProperty("--line");

      root.style.removeProperty("--sidebar-active");

      root.style.removeProperty("--font-sans-var");

      root.style.removeProperty("--font-serif-var");

      root.style.removeProperty("--font-mono-var");
    }

    writeStorage("zine-accent", accent);
    if (accent && theme !== "custom") {
      const root = document.documentElement;
      const fill = readable(accent, "#ffffff");
      root.style.setProperty("--accent", fill);
      root.style.setProperty("--accent-hover", `color-mix(in srgb, ${fill} 85%, black)`);
      root.style.setProperty("--accent-text", readable(accent, getComputedStyle(root).getPropertyValue("--shell")));
      root.style.setProperty("--sidebar-active", `color-mix(in srgb, ${fill} 18%, transparent)`);
    }
  }, [plugins, theme, customThemeConfig, accent]);

  useEffect(() => {
    writeStorage(AI_SETTINGS_KEY, JSON.stringify(aiSettings));
  }, [aiSettings]);

  // Save every changed note shortly after typing stops, not just the open one.
  useEffect(() => {
    const handle = window.setTimeout(() => void flush(), 500);
    return () => window.clearTimeout(handle);
  }, [notes, flush]);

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

  const visibleNotes = useMemo(
    () => notes.filter((note) => !isVaultLocked(note.vaultId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes, vaultLocks, unlockedVaultIds],
  );
  const selectedNote = visibleNotes.find((n) => n.id === selectedNoteId);
  const isLight = theme === "light" || theme === "freehand";
  const exportTheme: ExportTheme = theme === "freehand" ? "freehand" : isLight ? "light" : "dark";
  const isExcalidrawEnabled = Boolean(plugins.find((p) => p.id === "excalidraw")?.active);
  const selectedVault = vaults.find((vault) => vault.id === selectedVaultId);
  const selectedVaultNotes = visibleNotes.filter((note) => note.vaultId === selectedVaultId && !note.archived);

  const handleSelectSection = (section: SidebarSection) => {
    setActiveSection(section);
    setSelectedNoteId("");
  };

  const handleSelectNote = (id: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;
    setSelectedVaultId(note.vaultId);
    setSelectedNoteId(id);
    setActiveSection(isDrawing(note) ? "drawings" : "all-notes");
    previewContainerRef.current?.scrollTo(0, 0);
  };

  const handleSelectVault = (vaultId: string) => {
    if (isVaultLocked(vaultId)) {
      setVaultLockDialog({ mode: "unlock", vaultId });
      return;
    }
    setSelectedVaultId(vaultId);
    handleSelectSection("all-notes");
  };

  /** Follow a [[link]], creating the note if it does not exist yet. */
  const openLinkRef = useRef<(target: string) => void>(() => {});
  openLinkRef.current = (target) => {
    if (!selectedNote) return;
    const found = noteFinder(visibleNotes)(target, selectedNote.vaultId);
    if (found) return handleSelectNote(found.id);
    const name = target.split(/[#^]/)[0].split("/").pop()!.trim();
    // A link to a file Zine does not show, or to a heading in this note.
    if (!name || /\.(?!md$)[a-z0-9]{2,5}$/i.test(name)) return showToast(`Zine cannot open "${target}"`, "info");
    void ask("Create this note?", `"${name}" does not exist yet.`, "Create note").then((yes) => {
      if (yes) void addNote(name.replace(/\.md$/i, ""));
    });
  };
  const handleOpenLink = useCallback((target: string) => openLinkRef.current(target), []);

  const handleToggleVaultLock = (vaultId: string) => {
    if (!localAccount) {
      showToast("Set a password first, then lock the vault", "info");
      setIsLockSetupOpen(true);
      return;
    }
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
    setSelectedNoteId("");
    setActiveSection("all-notes");
    showToast("Vault unlocked");
  };

  const handleUpdateNote = (updated: Note) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.id === updated.id && note.content !== updated.content
          ? {
              ...note,
              content: updated.content,
              ...describe(updated.content, note.path, note.createdMs),
              updatedAt: new Date().toISOString(),
            }
          : note,
      ),
    );
  };

  const handleRenameNote = async (note: Note, title: string) => {
    // First-generation zine-ob notes keep their title in the header.
    if (readField(splitFrontmatter(note.content).yaml, "vaultId") !== undefined) {
      handleUpdateNote({ ...note, content: setField(note.content, "title", title) });
      return;
    }
    try {
      if (!(await flush())) return;
      const renamed = await renameVaultNote(note, title);
      saved.current.delete(note.id);
      saved.current.set(renamed.id, renamed.content);
      setNotes((prev) => prev.map((item) => (item.id === note.id ? renamed : item)));
      setSelectedNoteId((id) => (id === note.id ? renamed.id : id));
      // Links in other notes were rewritten on disk.
      await refresh();
    } catch (error) {
      showToast(errorText(error), "error");
      // Show the real title again.
      setNotes((prev) => prev.map((item) => (item.id === note.id ? { ...item, title: `${item.title} ` } : item)));
      setTimeout(() => setNotes((prev) => prev.map((item) => (item.id === note.id ? { ...item, title: note.title } : item))));
    }
  };

  const handleDeleteNote = async (id: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;
    if (!(await ask(`Delete "${note.title}"?`, "It moves to the vault's .trash folder, so you can get it back.", "Delete"))) return;
    try {
      if (!(await flush())) return;
      await trashVaultNote(note);
      saved.current.delete(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      setSelectedNoteId((prev) => (prev === id ? "" : prev));
      sfxDelete();
    } catch (error) {
      showToast(errorText(error), "error");
    }
  };

  const handleTogglePlugin = (id: string) => {
    sfxToggle();
    setPlugins((prev) =>
      prev.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
    );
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
    const created = await createVault(name, description);
    setVaults((prev) => [...prev, created]);
    setSelectedVaultId(created.id);
    handleSelectSection("all-notes");
    setIsVaultModalOpen(false);
    showToast(`Created in ${created.dir}`);
  };

  const handleAddExistingVault = async (dir: string, name = "", description = "") => {
    const vault = await openVault(dir, name, description);
    const { notes: all } = await refresh();
    setSelectedVaultId(vault.id);
    handleSelectSection("all-notes");
    setIsVaultModalOpen(false);
    showToast(`Opened ${vault.name}: ${all.filter((note) => note.vaultId === vault.id).length} notes`);
  };

  const toastTimer = useRef(0);

  const showToast = (
    message: string,
    type: "success" | "error" | "info" = "success",
    duration = 3000,
  ) => {
    setToast({ message, type });
    if (type === "error") sfxError();
    else sfxSuccess();
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), duration);
  };

  /** Run an export and report where the file went. */
  const runExport = async (work: (note: Note) => Promise<string | null>) => {
    setIsMoreMenuOpen(false);
    if (!selectedNote) return showToast("Open a note first", "info");
    try {
      const path = await work(selectedNote);
      if (path) showToast(`Saved to ${path}`);
    } catch (error) {
      showToast(`Export failed: ${errorText(error)}`, "error");
    }
  };

  const handleShare = () => runExport((note) => saveFile(`${note.title}.md`, note.content));
  const openExport = (format: "pdf" | "html") => {
    setIsMoreMenuOpen(false);
    if (!selectedNote || isDrawing(selectedNote)) return showToast("Open a note first", "info");
    setExportFormat(format);
  };
  const handleExport = (options: ExportOptions) => {
    const format = exportFormat;
    setExportFormat(null);
    void runExport(async (note) => {
      if (format === "html") return exportHtml(note, exportTheme, options);
      setIsExporting(true);
      try {
        return await exportPdf(note, exportTheme, options);
      } finally {
        setIsExporting(false);
      }
    });
  };
  const handlePrint = () => {
    if (!selectedNote || isDrawing(selectedNote)) return showToast("Open a note first", "info");
    printNote(selectedNote, exportTheme).catch((error) => showToast(`Print failed: ${errorText(error)}`, "error"));
  };

  const addNote = async (title: string, content = "") => {
    try {
      const created = await createVaultNote(selectedVaultId, title, content);
      saved.current.set(created.id, created.content);
      setNotes((prev) => [...prev, created]);
      setSelectedNoteId(created.id);
      setActiveSection(isDrawing(created) ? "drawings" : "all-notes");
      if (!isDrawing(created)) setViewMode((mode) => (mode === "preview" ? "edit" : mode));
      sfxNew();
    } catch (error) {
      showToast(errorText(error), "error");
    }
  };

  const handleNewNote = () => void addNote("Untitled");

  const handleCreatePeriodicNote = (period: "daily" | "weekly" | "monthly") => {
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const title = period === "daily" ? day : `${period === "weekly" ? "Weekly" : "Monthly"} review ${day}`;
    const existing = selectedVaultNotes.find((note) => note.title === title);
    if (existing) return handleSelectNote(existing.id);
    void addNote(
      title,
      period === "daily" ? "## Focus\n\n## Notes\n\n## Next step\n\n- [ ] " : "## Wins\n\n## Open loops\n\n## Next steps\n\n- [ ] ",
    );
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
    void addNote(
      opts.title,
      setField(buildDrawingContent(opts.linkToNoteId, { elements: [] }), "noteType", "drawing"),
    );
  };

  const handleEmbedDrawingPreview = (drawingNote: Note, pngDataUrl: string) => {
    const linkId = parseDrawingMeta(splitFrontmatter(drawingNote.content).body).linkedNoteId;
    const linked = notesRef.current.find((note) => note.id === linkId);
    if (!linked) return;
    handleUpdateNote({
      ...linked,
      content: upsertDrawingEmbedInNote(linked, drawingNote.title, drawingNote.id, pngDataUrl),
    });
  };

  const handleSidebarNew = () => {
    if (activeSection === "drawings") handleNewDrawing();
    else handleNewNote();
  };

  const handleArchiveNote = (id: string, archived = true) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;
    handleUpdateNote({ ...note, content: setField(note.content, "archived", archived) });
    if (archived) setSelectedNoteId((prev) => (prev === id ? "" : prev));
    showToast(archived ? "Archived" : "Restored");
  };

  const handleToggleDashboardTask = (task: NoteTask) => {
    const note = notesRef.current.find((item) => item.id === task.noteId);
    if (!note) return;
    const lines = note.content.split(/\r?\n/);
    if (!lines[task.line]) return;
    lines[task.line] = lines[task.line].replace(/\[( |x|X)\]/, task.done ? "[ ]" : "[x]");
    handleUpdateNote({ ...note, content: lines.join("\n") });
  };

  const handleCloseVault = async (vaultId: string) => {
    const vault = vaults.find((v) => v.id === vaultId);
    if (!vault) return;
    if (!(await ask(`Remove "${vault.name}" from Zine?`, `Your notes stay where they are, in ${vault.dir}.`, "Remove"))) return;
    try {
      if (!(await flush())) return;
      await closeVault(vaultId);
      setNotes((prev) => prev.filter((note) => note.vaultId !== vaultId));
      setVaults((prev) => prev.filter((item) => item.id !== vaultId));
      if (selectedVaultId === vaultId) {
        setSelectedVaultId(vaults.find((item) => item.id !== vaultId)?.id ?? "");
        handleSelectSection("folders");
      }
    } catch (error) {
      showToast(errorText(error), "error");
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
      const updated = await renameVault(vault.id, nextName);
      setVaults((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingVaultId(null);
    } catch (error) {
      showToast(errorText(error), "error");
    }
  };

  const handleResetDefaults = () => {
    setTheme("dark");
    setCustomThemeConfig(DEFAULT_CUSTOM_THEME);
    showToast("Appearance reset");
  };

  const renderMainContent = () => {
    if (activeSection === "all-notes" && !selectedNote) {
      const recentNotes = selectedVaultNotes
        .filter((note) => !isDrawing(note))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 9);

      const dashboardTasks = noteTasks(selectedVaultNotes);
      const openTasks = dashboardTasks.filter((task) => !task.done);

      return (
        <div className="flex-1 px-6 py-8 md:px-10 bg-bg overflow-y-auto no-scrollbar">
          <div className="max-w-6xl mx-auto space-y-7">
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-[28px] leading-tight">Home</h1>
                <p className="text-sm text-muted mt-1.5">
                  Your notes and tasks in {selectedVault?.name ?? "your vault"}.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="segmented" aria-label="Notes layout">
                  <button
                    onClick={() => setGraphViewMode("cards")}
                    aria-pressed={graphViewMode === "cards"}
                    className={graphViewMode === "cards" ? "active" : ""}
                  >
                    Notes
                  </button>
                  <button
                    onClick={() => setGraphViewMode("graph")}
                    aria-pressed={graphViewMode === "graph"}
                    className={graphViewMode === "graph" ? "active" : ""}
                  >
                    Graph
                  </button>
                </div>
                <button onClick={handleNewNote} className="primary-button">
                  <Plus size={15} /> New note
                </button>
              </div>
            </header>

            {graphViewMode === "graph" ? (
              <div className="h-[600px] bg-paper rounded-xl border border-line overflow-hidden">
                <GraphView notes={selectedVaultNotes} onSelectNote={handleSelectNote} />
              </div>
            ) : (
              <div className="dashboard-grid">
                <section className="dashboard-main">
                  <div className="section-heading">
                    <h2>Recent notes</h2>
                    <button onClick={() => setIsSearchModalOpen(true)} className="section-action">Find a note <kbd>⌘K</kbd></button>
                  </div>
                  {recentNotes.length === 0 ? (
                    <section className="empty-state">
                      <EmptyIllustration className="mx-auto mb-4 h-32 w-44" />
                      <h2>No notes yet</h2>
                      <p>Create your first note in {selectedVault?.name ?? "this vault"}, or press ⌘N.</p>
                      <button onClick={handleNewNote} className="primary-button">
                        <Plus size={15} /> Create a note
                      </button>
                    </section>
                  ) : (
                    <section className="recent-notes" aria-label="Recent notes">
                      {recentNotes.map((note) => {
                        const vault = vaults.find((item) => item.id === note.vaultId);
                        const folder = note.path.split("/").slice(0, -1).join(" / ") || vault?.name;
                        return (
                          <button
                            key={note.id}
                            type="button"
                            onClick={() => handleSelectNote(note.id)}
                            className="recent-note"
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                <h3>{note.title}</h3>
                                <span className="recent-note-path">{folder}</span>
                              </span>
                              <span className="recent-note-excerpt">{excerpt(note, 220)}</span>
                              {note.tags.length > 0 && (
                                <span className="recent-note-tags">
                                  {note.tags.slice(0, 3).map((tag) => `#${tag}`).join("  ")}
                                </span>
                              )}
                            </span>
                            <time>{note.date}</time>
                          </button>
                        );
                      })}
                    </section>
                  )}
                </section>

                <aside className="dashboard-side">
                  <section className="quick-actions">
                    <h2>Quick actions</h2>
                    <button onClick={handleNewNote}><Plus size={15} /> New note</button>
                    <button onClick={() => setIsSearchModalOpen(true)}><Search size={15} /> Find a note</button>
                    <button onClick={() => setGraphViewMode("graph")}><Network size={15} /> Open graph</button>
                  </section>

                  <section className="tasks-panel">
                    <div className="section-heading">
                      <h2>Tasks</h2>
                      <span className="task-count">{openTasks.length} open</span>
                    </div>
                    {openTasks.length === 0 ? (
                      <p className="tasks-empty">No open tasks. Add `- [ ]` to any note to create one.</p>
                    ) : (
                      openTasks.slice(0, 5).map((task) => (
                        <div className="task-row" key={`${task.noteId}:${task.line}`}>
                          <button
                            type="button"
                            className="task-check"
                            aria-label={`Complete ${task.text}`}
                            aria-pressed={task.done}
                            onClick={() => handleToggleDashboardTask(task)}
                          >
                            <Check size={12} />
                          </button>
                          <button type="button" className="task-open" onClick={() => handleSelectNote(task.noteId)}>
                            {task.text}
                            <small>{task.noteTitle}</small>
                          </button>
                        </div>
                      ))
                    )}
                    <p className="tasks-summary">{openTasks.length} open · {dashboardTasks.length - openTasks.length} completed</p>
                  </section>
                </aside>
              </div>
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
                <div
                  key={vault.id}
                  onClick={() => handleSelectVault(vault.id)}
                  className="bg-paper p-6 rounded-2xl border border-line cursor-pointer group hover:border-accent/50 transition-colors"
                >
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-white transition-colors">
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
                          className="font-bold text-lg bg-transparent border-b border-accent/40 focus:border-accent"
                          autoFocus
                        />
                      ) : (
                        <h3 className="font-bold text-lg">{vault.name}</h3>
                      )}

                      <p className="text-[11px] text-muted font-bold">
                        {notes.filter((n) => n.vaultId === vault.id).length}{" "}
                        Documents
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-6 pt-4 border-t border-line/50">
                    <p className="text-[10px] text-muted font-mono truncate min-w-0 mr-3" title={vault.dir}>
                      {vault.dir}
                    </p>

                    <div className="flex items-center gap-4">
                      {editingVaultId === vault.id ? (
                        <>
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRenameVault(vault);
                            }}
                            className="text-[11px] font-bold text-accent hover:underline"
                          >
                            Save
                          </button>
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setEditingVaultId(null);
                              setVaultRenameDraft("");
                            }}
                            className="text-[11px] font-bold text-muted hover:underline"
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
                          className="text-[11px] font-bold text-accent hover:underline"
                        >
                          Rename
                        </button>
                      )}

                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          handleToggleVaultLock(vault.id);
                        }}
                        className="text-[11px] font-bold text-accent hover:underline flex items-center gap-1"
                      >
                        <LockKeyhole size={12} />
                        {vaultLocks[vault.id] ? "Unlock" : "Lock"}
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();

                          setPreviewVaultId(vault.id);
                        }}
                        className="text-[11px] font-bold text-accent hover:underline flex items-center gap-1"
                      >
                        Files
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <button
                onClick={() => setIsVaultModalOpen(true)}
                className="border-2 border-dashed border-line rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-muted hover:border-accent hover:text-accent transition-all group"
              >
                <div className="w-10 h-10 rounded-full bg-bg flex items-center justify-center group-hover:bg-accent/10">
                  <Plus size={20} />
                </div>

                <span className="font-bold text-sm">
                  Create New Vault
                </span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "drawings") {
      const vaultDrawings = selectedVaultNotes.filter(isDrawing);

      if (!selectedNote || !isDrawing(selectedNote)) {
        return (
          <div className="flex-1 p-12 bg-bg overflow-y-auto">
            <div className="max-w-5xl mx-auto">
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h1 className="text-4xl font-serif font-bold mb-2">Drawings</h1>
                  <p className="text-muted">
                    Excalidraw canvases, saved in your vault.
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
                        className="px-3 py-1.5 rounded-lg bg-accent text-white text-[11px] font-bold"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteNote(drawing.id);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-red-400/40 text-red-400 text-[11px] font-bold hover:bg-red-500/10"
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
              theme={isLight ? "light" : "dark"}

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
              notes={selectedVaultNotes}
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
                    <span className="mb-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-bold">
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
                    className="bg-paper border border-line rounded-xl pl-10 pr-4 py-2 text-sm focus:border-accent w-64"
                  />
                </div>

                <input
                  type="text"
                  placeholder="GitHub plugin repo URL..."
                  value={pluginImportUrl}
                  onChange={(e) => setPluginImportUrl(e.target.value)}
                  className="bg-paper border border-line rounded-xl px-4 py-2 text-sm focus:border-accent w-72"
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
                <span className="mr-2 text-xs font-bold text-muted">Quick actions</span>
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
                        className={`px-2 py-1 rounded text-[11px] font-bold ${plugin.active ? "bg-emerald-100 text-emerald-700" : "bg-muted/10 text-muted"}`}
                      >
                        {plugin.active ? "Active" : "Disabled"}
                      </div>

                      <span className="text-[9px] text-muted mt-1 font-mono">
                        {plugin.downloads} downloads
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold mb-1">{plugin.name}</h3>

                  <p className="text-[11px] text-muted mb-2 font-mono tracking-tighter">
                    By {plugin.author}
                  </p>

                  <p className="text-xs text-muted mb-6 leading-relaxed flex-1">
                    {plugin.description}
                    <span className="mt-3 block border-t border-line pt-3 text-[11px] text-ink/70">{capability.label}: {capability.description}</span>
                  </p>

                  <button
                    onClick={() => handleTogglePlugin(plugin.id)}
                    className={`w-full py-2 rounded-lg text-xs font-bold transition-colors ${plugin.active ? "bg-muted/10 text-muted hover:bg-muted/20" : "bg-accent text-white hover:bg-accent/90"}`}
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
          <div className="max-w-2xl mx-auto">
            <header className="mb-10">
              <h1 className="text-4xl font-serif font-bold mb-2">Import</h1>
              <p className="text-muted">Bring in notes from Obsidian, or from any folder of Markdown files.</p>
            </header>
            <div className="bg-paper rounded-2xl border border-line p-8">
              <h2 className="text-xl mb-2">Open a folder as a vault</h2>
              <p className="text-muted mb-6 leading-relaxed">
                Zine edits the files where they are. Nothing is copied, and you can keep using the folder in Obsidian at the same time.
              </p>
              <button className="primary-button" onClick={() => setIsVaultModalOpen(true)}>
                <Folder size={16} /> Open a folder
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (activeSection === "archived") {
      const archivedNotes = visibleNotes.filter((n) => n.archived);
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
                  <div
                    key={note.id}
                    className="bg-paper border border-line rounded-xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <h3 className="font-semibold text-ink">{note.title}</h3>
                      <p className="text-sm text-muted">{note.path}</p>
                    </div>
                    <button
                      onClick={() => handleArchiveNote(note.id, false)}
                      className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors"
                    >
                      Restore
                    </button>
                  </div>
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
            <header className="mb-8">
              <h1 className="text-[28px] leading-tight mb-2">Settings</h1>
              <p className="text-sm text-muted">Appearance, storage and search preferences.</p>
            </header>

            <div className="space-y-8">
              <section>
                <h3 className="settings-heading">
                  Appearance & Themes
                </h3>

                <ThemeSettings
                  accent={accent}
                  onAccentChange={setAccent}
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
                <h3 className="settings-heading">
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
                              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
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
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-accent"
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
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-accent"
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
                            className="w-full rounded-xl border border-line bg-paper px-4 py-3 focus:border-accent"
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
                <h3 className="settings-heading">
                  Workspace
                </h3>

                <div className="bg-paper rounded-2xl border border-line overflow-hidden">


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
                      {vaults.length} vaults, {notes.length} notes
                    </span>
                  </button>

                  {openSettingsPanel === "storage" && (
                    <ul className="divide-y divide-line border-b border-line">
                      {vaults.map((vault) => (
                        <li key={vault.id} className="px-5 py-3 text-sm">
                          <b>{vault.name}</b>
                          <span className="block text-xs font-mono text-muted break-all">{vault.dir}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <label className="p-4 flex items-center justify-between">
                    <span className="flex items-center gap-3 text-sm font-medium">
                      <Volume2 size={18} className="text-muted" /> Interface sounds
                    </span>
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[var(--accent)]"
                      checked={soundsOn}
                      onChange={(event) => {
                        setSfxEnabled(event.target.checked);
                        setSoundsOn(event.target.checked);
                      }}
                    />
                  </label>
                </div>
              </section>



              <div className="pt-8 flex justify-end gap-4">
                <button onClick={handleResetDefaults} className="px-6 py-2 text-sm font-medium text-muted hover:text-ink transition-colors">
                  Reset appearance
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
                <h3 className="text-xs font-bold text-muted mb-4">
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

            <div className="bg-paper rounded-2xl border border-line overflow-hidden divide-y divide-line">
              <button type="button" onClick={() => setIsProfileModalOpen(true)} className="account-row">
                <UserCircle size={18} /> Edit profile
              </button>
              <button
                type="button"
                className="account-row"
                onClick={async () => {
                  if (!localAccount) return setIsLockSetupOpen(true);
                  if (await ask("Remove the password?", "Zine will open without asking, and locked vaults will unlock.", "Remove password")) {
                    handleResetLocalAccount();
                    setVaultLocks({});
                  }
                }}
              >
                <Lock size={18} /> {localAccount ? "Remove password lock" : "Set a password lock"}
                <small>Hides notes in Zine. Files on disk are not encrypted.</small>
              </button>
              <a href="https://github.com/Aayush-Ate" className="account-row">
                <Github size={18} /> GitHub profile <ExternalLink size={14} className="ml-auto" />
              </a>
              {localAccount && (
                <button type="button" onClick={handleSignOut} className="account-row text-red-400">
                  <LockKeyhole size={18} /> Lock now
                </button>
              )}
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
                  About Zine
                </h2>

                <p className="text-muted leading-relaxed mb-4">
                  I built the first version myself about a year ago as an
                  Electron app, around 1 GB. This version is a rewrite in Rust
                  with Tauri, made with AI assistance, and the installer is
                  about 7 MB.
                </p>

                <p className="text-muted leading-relaxed mb-6">
                  The format draws on{" "}
                  <span className="text-ink font-bold">Dan Hollick's</span>{" "}
                  diagrams; vaults and plugins follow{" "}
                  <span className="text-ink font-bold">Obsidian</span>.
                </p>

                <div className="flex gap-4">
                  <a
                    href="mailto:aayushate@gmail.com"
                    className="primary-button px-6 py-2"
                  >
                    Contact Support
                  </a>


                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-paper p-6 rounded-2xl border border-line shadow-sm">
                  <h3 className="font-bold mb-2">Keyboard Shortcuts</h3>

                  <ul className="text-xs text-muted space-y-2">
                    {[["Find a note", "⌘K"], ["New note", "⌘N"], ["Switch Write and Read", "⌘E"], ["Save now", "⌘S"], ["Print", "⌘P"], ["Show or hide the sidebar", "⌘\\"]].map(([label, keys]) => (
                      <li key={keys} className="flex justify-between">
                        <span>{label}</span>
                        <kbd className="bg-bg px-1.5 rounded border border-line">{keys}</kbd>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-paper p-6 rounded-2xl border border-line shadow-sm">
                  <h3 className="font-bold mb-2">Open Source</h3>

                  <p className="text-xs text-muted mb-4">
                    Contribute to the project or report issues on GitHub.
                  </p>

                  <a
                    href="https://github.com/Aayush-Ate/zine-ob"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-accent hover:underline flex items-center gap-2"
                  >
                    <Github size={14} />
                    Zine on GitHub
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (selectedNote && selectedNote.noteType === "drawing") {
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
              theme={isLight ? "light" : "dark"}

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
            {/* The page stays mounted while writing: exports read it. */}
            {viewMode !== "preview" && (
              <div className={`h-full border-r border-line bg-paper ${viewMode === "both" ? "w-full md:w-1/2" : "w-full"}`}>
                <NoteEditor note={selectedNote} onUpdate={handleUpdateNote} plugins={plugins} />
              </div>
            )}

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
              <ZineLayout
                key={selectedNote.id}
                note={selectedNote}
                notes={visibleNotes}
                vault={selectedVault}
                attachments={attachments[selectedNote.vaultId] ?? NO_FILES}
                plugins={plugins}
                onOpenLink={handleOpenLink}
                onSelectNote={handleSelectNote}
                onShare={handleShare}
                onExport={() => openExport("pdf")}
                onPrint={handlePrint}
                containerRef={previewContainerRef}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-muted">
            <EmptyIllustration className="h-36 w-48 opacity-80" />
            <p className="text-sm italic">Select a document to begin</p>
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
  const showSplash = isLoading;

  return (
    <div className="cartesian-app flex h-screen w-full overflow-hidden bg-bg text-ink">
      <AnimatePresence>
        {showSplash && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-bg flex flex-col items-center justify-center"
          >
            <h1 className="text-3xl font-serif font-bold text-ink">zine-ob</h1>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            role="status"
            className="fixed inset-x-0 bottom-8 z-[300] flex justify-center px-6 pointer-events-none"
          >
            <div
              className={`px-5 py-3 rounded-xl shadow-2xl border max-w-xl ${
                toast.type === "error"
                  ? "bg-red-500 border-red-600 text-white"
                  : toast.type === "info"
                    ? "bg-accent border-accent text-white"
                    : "bg-ink border-ink text-bg"
              }`}
            >
              <p className="text-sm font-medium break-words">{toast.message}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {exportFormat && selectedNote && (
        <ExportDialog
          format={exportFormat}
          title={selectedNote.title}
          layout={selectedNote.layoutType}
          onClose={() => setExportFormat(null)}
          onExport={handleExport}
        />
      )}

      <AnimatePresence>
        {isExporting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/50 flex items-center justify-center"
          >
            <div className="bg-paper p-8 rounded-3xl shadow-2xl border border-line flex flex-col items-center gap-4">
              <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin" />

              <p className="text-sm font-medium text-ink">Making the PDF</p>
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
          userName={userProfile.name}
          notes={visibleNotes}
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
          onCloseVault={handleCloseVault}
        />
      </motion.div>

      {/* Main Content Area */}

      <div id="zine-main" className="flex-1 flex flex-col h-full overflow-hidden relative">
<header data-tauri-drag-region className={`topbar ${isSidebarOpen ? "" : "topbar-wide"}`}>
          <div data-tauri-drag-region className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-bg rounded-lg text-muted hover:text-ink transition-colors"
              title="Toggle Sidebar (⌘\)"
              aria-label="Toggle sidebar"
            >
              <Folder size={18} />
            </button>

            <div className="w-px h-4 bg-line" />

            {activeSection === "all-notes" && selectedNote ? (
              <TitleInput key={selectedNote.id} note={selectedNote} onRename={(title) => void handleRenameNote(selectedNote, title)} />
            ) : (
              <h2 className="text-sm font-semibold text-ink">
                {activeSectionLabel}
              </h2>
            )}

            <div className="text-xs text-muted min-w-0 hidden lg:flex items-center gap-1 whitespace-nowrap">
              <button
                onClick={() => setActiveSection("folders")}
                className="hover:text-ink transition-colors"
              >
                Library
              </button>
              <span>/</span>
              {activeSection === "all-notes" && selectedVault ? (
                <button
                  onClick={() => handleSelectSection("all-notes")}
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
                aria-label="Find a note"
                title="Find a note (⌘K)"
              >
                <Search size={18} />
              </button>

              <div className="relative" ref={moreMenuRef}>
                <button
                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                  className={`p-2 transition-colors ${isMoreMenuOpen ? "text-accent" : "text-muted hover:text-ink"}`}
                  aria-label="More note actions"
                  aria-expanded={isMoreMenuOpen}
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
                            setTheme(isLight ? "dark" : "light");
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          {isLight ? (
                            <Moon size={16} />
                          ) : (
                            <Sun size={16} />
                          )}

                          <span>
                            {isLight ? "Dark Mode" : "Light Mode"}
                          </span>
                        </button>

                        <div className="h-px bg-line my-1" />

                        <button
                          onClick={() => openExport("pdf")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export PDF…</span>
                        </button>

                        <button
                          onClick={() => openExport("html")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Download size={16} />

                          <span>Export HTML…</span>
                        </button>



                        <div className="h-px bg-line my-1" />

                        <button
                          onClick={() => handleSelectSection("plugins")}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                        >
                          <Puzzle size={16} />

                          <span>Plugin Manager</span>
                        </button>

                        <button
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            if (selectedNote) void handleDeleteNote(selectedNote.id);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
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
            notes={visibleNotes}
            onSelectNote={handleSelectNote}
            onNavigateToSettings={() => handleSelectSection("settings")}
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
            onClose={() => setPreviewVaultId(null)}
            onSelectNote={handleSelectNote}
            vault={vaults.find((v) => v.id === previewVaultId)!}
            notes={visibleNotes.filter((n) => n.vaultId === previewVaultId)}
          />
        )}
      </AnimatePresence>

      <DrawingCreateModal
        isOpen={isDrawingModalOpen}
        onClose={() => setIsDrawingModalOpen(false)}
        notes={selectedVaultNotes}
        onConfirm={handleDrawingCreateConfirm}
      />

      <PluginBrowser
        isOpen={isPluginBrowserOpen}
        onClose={() => setIsPluginBrowserOpen(false)}
        onInstall={handleInstallPlugin}
        installedPlugins={plugins}
      />

      {isOnboardingOpen && !isLoading && (
        <OnboardingModal
          onOpenFolder={(dir) => handleAddExistingVault(dir)}
          onDone={() => {
            writeStorage("zine-onboarding-complete", "true");
            setIsOnboardingOpen(false);
          }}
        />
      )}

      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialName={userProfile.name}
        initialEmail={userProfile.email}
        onSave={handleSaveProfile}
      />

      <LocalAccountGate
        account={localAccount}
        isOpen={isLockSetupOpen || (Boolean(localAccount) && !isAuthenticated)}
        onCancel={localAccount ? undefined : () => setIsLockSetupOpen(false)}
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
