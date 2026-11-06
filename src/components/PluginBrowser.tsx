import React, { useEffect, useMemo, useState } from "react";
import { Plugin } from "../lib/types";
import {
  fetchCommunityPluginCatalog,
  type ObsidianCatalogEntry,
} from "../lib/githubImport";
import {
  Search,
  Download,
  ExternalLink,
  X,
  Check,
  Puzzle,
  Layers3,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface PluginBrowserProps {
  isOpen: boolean;
  onClose: () => void;
  onInstall: (plugin: Plugin) => void;
  installedPlugins: Plugin[];
}

type CommunityPlugin = Plugin & {
  model: "Open Source" | "Freemium";
  sourceUrl: string;
  repo: string;
};

const CATEGORY_FILTERS = [
  "All",
  "Editor",
  "UI",
  "Sync",
  "AI",
  "PDF",
  "Tech",
  "Export",
  "Media",
] as const;

type CategoryFilter = (typeof CATEGORY_FILTERS)[number];

const CATEGORY_KEYWORDS: Record<Exclude<CategoryFilter, "All">, string[]> = {
  Editor: ["editor", "table", "task", "template", "outliner", "writing", "markdown", "latex", "math"],
  UI: ["theme", "style", "icon", "calendar", "kanban", "pane", "sidebar", "toolbar", "card"],
  Sync: ["sync", "git", "backup", "cloud", "obsidian-git", "remote"],
  AI: ["ai", "gpt", "llm", "copilot", "smart", "assistant", "openai", "chatgpt"],
  PDF: ["pdf", "annotation", "annotate"],
  Tech: ["dev", "debug", "console", "api", "script", "code", "dataview", "query"],
  Export: ["export", "publish", "print", "share"],
  Media: ["image", "audio", "video", "map", "drawing", "excalidraw", "whiteboard", "emoji"],
};

function classifyEntry(entry: ObsidianCatalogEntry): CommunityPlugin["category"] {
  const haystack = `${entry.id} ${entry.name} ${entry.description}`.toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as [
    Exclude<CategoryFilter, "All">,
    string[],
  ][]) {
    if (keywords.some((keyword) => haystack.includes(keyword))) {
      return category;
    }
  }
  return "Tech";
}

function fileType(entry: ObsidianCatalogEntry): CommunityPlugin["model"] {
  // The manifest has no licensing field; infer the badge from the repo owner.
  const freemiumOwners = new Set(["readwise", "craftdocs", "notion"]);
  if (freemiumOwners.has(entry.author?.toLowerCase?.())) return "Freemium";
  if (entry.repo) return "Open Source";
  return "Open Source";
}

function mapCatalogEntry(entry: ObsidianCatalogEntry): CommunityPlugin {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    author: entry.author,
    downloads: "GitHub",
    active: false,
    category: classifyEntry(entry),
    model: fileType(entry),
    sourceUrl: entry.repo
      ? `https://github.com/${entry.repo}`
      : "https://github.com/obsidianmd/obsidian-releases",
    repo: entry.repo,
  };
}

function toCount(downloads: string) {
  if (downloads.endsWith("M")) {
    return Number.parseFloat(downloads) * 1_000_000;
  }
  if (downloads.endsWith("K")) {
    return Number.parseFloat(downloads) * 1_000;
  }
  return Number.parseFloat(downloads) || 0;
}

function formatDownloads(value: number) {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}K`;
  }
  return `${value}`;
}

export const PluginBrowser: React.FC<PluginBrowserProps> = ({
  isOpen,
  onClose,
  onInstall,
  installedPlugins,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("All");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [communityPlugins, setCommunityPlugins] = useState<
    CommunityPlugin[]
  >([]);

  // Fetch the live Obsidian index whenever the browser opens; fall back to the
  // last cached list so the browser is still usable offline.
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setIsRefreshing(true);

    fetchCommunityPluginCatalog().then((result) => {
      if (cancelled) return;
      setIsRefreshing(false);
      if (result.ok) {
        setCommunityPlugins(result.data.map(mapCatalogEntry));
        setRefreshError(null);
        setLastRefreshedAt(new Date());
      } else if (communityPlugins.length === 0 && "error" in result) {
        setRefreshError(result.error);
      }
    });

    return () => {
      cancelled = true;
    };
    // communityPlugins intentionally omitted: we only need the "was earlier
    // fetch empty" fallback signal, and re-runs go through isOpen instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const filteredPlugins = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return communityPlugins.filter((plugin) => {
      const matchesCategory =
        selectedCategory === "All" || plugin.category === selectedCategory;
      const matchesQuery =
        !query ||
        plugin.name.toLowerCase().includes(query) ||
        plugin.description.toLowerCase().includes(query) ||
        plugin.author.toLowerCase().includes(query) ||
        plugin.category.toLowerCase().includes(query);

      return matchesCategory && matchesQuery;
    });
  }, [searchQuery, selectedCategory, communityPlugins]);

  // Popularity sort: entries without GitHub data sink to the bottom.
  const sortedPlugins = useMemo(
    () => [...filteredPlugins].sort((a, b) => toCount(b.downloads) - toCount(a.downloads)),
    [filteredPlugins],
  );

  const visiblePlugins = sortedPlugins.slice(0, 120);

  const installedIds = useMemo(
    () => new Set(installedPlugins.map((plugin) => plugin.id)),
    [installedPlugins],
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-6xl bg-paper rounded-3xl shadow-2xl border border-line overflow-hidden flex flex-col max-h-[88vh]"
          >
            <header className="p-8 border-b border-line flex items-center justify-between bg-bg/30">
              <div>
                <h2 className="text-2xl font-serif font-bold flex items-center gap-3">
                  <Puzzle className="text-accent" />
                  Browse Community Plugins
                </h2>
                <p className="text-sm text-muted mt-1">
                  Live Obsidian community index
                  {lastRefreshedAt
                    ? ` · updated ${lastRefreshedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    // Re-trigger the fetch effect by toggling isRefreshing manually.
                    setIsRefreshing(true);
                    fetchCommunityPluginCatalog().then((result) => {
                      setIsRefreshing(false);
                      if (result.ok) {
                        setCommunityPlugins(result.data.map(mapCatalogEntry));
                        setRefreshError(null);
                        setLastRefreshedAt(new Date());
                      } else if ("error" in result) {
                        setRefreshError(result.error);
                      }
                    });
                  }}
                  disabled={isRefreshing}
                  className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-[11px] font-bold uppercase tracking-widest text-muted hover:text-ink hover:border-accent/40 transition-colors disabled:opacity-50"
                  title="Refresh the community plugin index from obsidianmd/obsidian-releases"
                >
                  <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
                  Refresh
                </button>

                <button
                  onClick={onClose}
                  className="p-2 hover:bg-ink/5 rounded-full transition-colors"
                  aria-label="Close plugin browser"
                >
                  <X size={20} />
                </button>
              </div>
            </header>

            <div className="p-6 border-b border-line bg-bg/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[280px]">
                  <Search
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <input
                    type="text"
                    placeholder={`Search ${communityPlugins.length.toLocaleString()} community plugins...`}
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="w-full bg-paper border border-line rounded-2xl pl-12 pr-4 py-3 text-sm outline-none focus:border-accent transition-all"
                  />
                </div>

                <div className="flex items-center gap-2 text-xs text-muted bg-paper border border-line rounded-2xl px-4 py-3">
                  <Layers3 size={14} />
                  <span className="font-bold text-ink">
                    {communityPlugins.length.toLocaleString()}
                  </span>
                  indexed plugins
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {CATEGORY_FILTERS.map((category) => (
                  <button
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-widest transition-colors ${
                      selectedCategory === category
                        ? "bg-accent text-white"
                        : "bg-paper border border-line text-muted hover:text-ink"
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>

              {refreshError && communityPlugins.length === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 px-4 py-2 text-xs text-amber-700 dark:text-amber-300">
                  Could not reach the Obsidian index: {refreshError}. Use{" "}
                  <em>Refresh</em> to try again, or import a plugin by GitHub URL
                  from the Plugins section.
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-b border-line text-xs text-muted">
              Showing {visiblePlugins.length} of{" "}
              {sortedPlugins.length.toLocaleString()} matches
              {isRefreshing ? " · fetching latest index…" : ""}
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 no-scrollbar">
              {visiblePlugins.map((plugin) => {
                const isInstalled = installedIds.has(plugin.id);

                return (
                  <div
                    key={plugin.id}
                    className="p-5 rounded-2xl border border-line hover:border-accent/30 hover:shadow-md transition-all group bg-bg/50 flex flex-col"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex flex-col gap-1">
                        <h3 className="font-bold text-ink group-hover:text-accent transition-colors">
                          {plugin.name}
                        </h3>
                        <span className="text-[10px] text-muted font-mono uppercase tracking-tighter">
                          By {plugin.author}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-muted font-mono">
                        <Download size={10} />
                        {plugin.downloads}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mb-3">
                      <span
                        className={`px-2 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest ${
                          plugin.model === "Freemium"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {plugin.model}
                      </span>
                      <span className="px-2 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest bg-accent/10 text-accent">
                        {plugin.category}
                      </span>
                    </div>

                    <p className="text-xs text-muted leading-relaxed mb-6 flex-1">
                      {plugin.description}
                    </p>

                    <div className="flex items-center justify-between">
                      <a
                        href={plugin.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold uppercase tracking-widest text-accent flex items-center gap-1 hover:underline"
                      >
                        <ExternalLink size={10} />
                        Source
                      </a>

                      <button
                        disabled={isInstalled}
                        onClick={() => onInstall(plugin)}
                        className={`px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${
                          isInstalled
                            ? "bg-emerald-100 text-emerald-700 cursor-default flex items-center gap-1"
                            : "bg-accent text-bg hover:bg-accent/90 shadow-sm hover:shadow-md"
                        }`}
                      >
                        {isInstalled ? (
                          <>
                            <Check size={12} /> Installed
                          </>
                        ) : (
                          "Install"
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="p-4 bg-bg/50 border-t border-line text-center">
              <p className="text-[10px] text-muted uppercase tracking-[0.2em]">
                Live catalog: obsidianmd/obsidian-releases · community-plugins.json
              </p>
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
