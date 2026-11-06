import type { Plugin, ThemeConfig, ThemeType } from "./types";

export type GithubImportResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function parseGithubRepo(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const normalized = trimmed
    .replace(/^git@github\.com:/, "https://github.com/")
    .replace(/\.git$/i, "");

  try {
    const url = new URL(normalized.startsWith("http") ? normalized : `https://${normalized}`);
    if (url.hostname !== "github.com") return null;
    const [owner, repo] = url.pathname.split("/").filter(Boolean);
    if (!owner || !repo) return null;
    return { owner, repo: repo.replace(/\.git$/i, "") };
  } catch {
    return null;
  }
}

/** Convert github.com browse URLs to raw.githubusercontent.com */
export function toGithubRawUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (url.hostname === "raw.githubusercontent.com") return url.toString();

    if (url.hostname !== "github.com") return null;

    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;

    const [owner, rawRepo, type, branch, ...rest] = parts;
    const repo = rawRepo.replace(/\.git$/i, "");
    if (type === "blob" && branch && rest.length > 0) {
      return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join("/")}`;
    }
    if (type === "tree" && branch && rest.length > 0) {
      return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join("/")}`;
    }

    // Repo root — try common theme/plugin manifest paths
    return `https://raw.githubusercontent.com/${owner}/${repo}/main/manifest.json`;
  } catch {
    return null;
  }
}

async function fetchGithubJson<T>(url: string): Promise<GithubImportResult<T>> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json,application/json" },
    });
    if (!response.ok) {
      return { ok: false, error: `GitHub fetch failed (${response.status})` };
    }
    return { ok: true, data: (await response.json()) as T };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Failed to fetch from GitHub",
    };
  }
}

export async function fetchGithubText(url: string): Promise<GithubImportResult<string>> {
  const raw = toGithubRawUrl(url) ?? url;
  try {
    const response = await fetch(raw, { headers: { Accept: "text/plain,*/*" } });
    if (!response.ok) {
      return { ok: false, error: `GitHub fetch failed (${response.status})` };
    }
    return { ok: true, data: await response.text() };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Failed to fetch from GitHub",
    };
  }
}

function parseCssThemeVariables(css: string): Partial<ThemeConfig["colors"]> {
  const colors: Partial<ThemeConfig["colors"]> = {};
  const map: Record<string, keyof ThemeConfig["colors"]> = {
    "--bg": "bg",
    "--paper": "paper",
    "--ink": "ink",
    "--muted": "muted",
    "--accent": "accent",
    "--line": "line",
    "--color-bg": "bg",
    "--color-paper": "paper",
    "--color-ink": "ink",
    "--color-muted": "muted",
    "--color-accent": "accent",
    "--color-line": "line",
    "--background-primary": "bg",
    "--background-secondary": "paper",
    "--text-normal": "ink",
    "--text-muted": "muted",
    "--interactive-accent": "accent",
  };

  for (const [varName, key] of Object.entries(map)) {
    const re = new RegExp(`${varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*([^;\\n]+)`, "i");
    const match = css.match(re);
    if (match?.[1]) {
      const value = match[1].trim().replace(/['"]/g, "");
      if (value.startsWith("#") || value.startsWith("rgb")) {
        colors[key] = value;
      }
    }
  }
  return colors;
}

export async function importThemeFromGithubUrl(
  url: string,
  fallback: ThemeConfig,
): Promise<GithubImportResult<ThemeConfig>> {
  const candidates = [
    url,
    toGithubRawUrl(url),
    url.replace(/\/$/, "") + "/theme.css",
    url.replace(/\/$/, "") + "/style.css",
    url.replace(/manifest\.json$/, "theme.css"),
  ].filter(Boolean) as string[];

  for (const candidate of [...new Set(candidates)]) {
    const result = await fetchGithubText(candidate);
    if (!result.ok) continue;

    const text = result.data.trim();
    if (text.startsWith("{")) {
      try {
        const json = JSON.parse(text) as Record<string, unknown>;
        const colors = (json.colors ?? json.theme ?? json) as Record<string, string>;
        if (colors && typeof colors === "object") {
          return {
            ok: true,
            data: {
              type: "custom" as ThemeType,
              fontSans: (json.fontSans as string) || fallback.fontSans,
              fontSerif: (json.fontSerif as string) || fallback.fontSerif,
              fontMono: (json.fontMono as string) || fallback.fontMono,
              colors: {
                bg: colors.bg || fallback.colors.bg,
                paper: colors.paper || fallback.colors.paper,
                ink: colors.ink || fallback.colors.ink,
                muted: colors.muted || fallback.colors.muted,
                accent: colors.accent || fallback.colors.accent,
                line: colors.line || fallback.colors.line,
              },
            },
          };
        }
      } catch {
        /* try next */
      }
    }

    const parsed = parseCssThemeVariables(text);
    if (Object.keys(parsed).length >= 2) {
      return {
        ok: true,
        data: {
          type: "custom",
          fontSans: fallback.fontSans,
          fontSerif: fallback.fontSerif,
          fontMono: fallback.fontMono,
          colors: { ...fallback.colors, ...parsed },
        },
      };
    }
  }

  return {
    ok: false,
    error: "Could not parse theme from URL. Use a direct CSS file, theme.json, or GitHub repo with theme.css.",
  };
}

// --- Live Obsidian community plugin index -------------------------------

export interface ObsidianCatalogEntry {
  id: string;
  name: string;
  author: string;
  description: string;
  repo: string;
}

const COMMUNITY_PLUGINS_RAW_URL =
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-plugins.json";

/**
 * Fetch the live Obsidian community plugin index (8,700+ entries).
 * Returns a typed result so callers can fall back to the bundled snapshot.
 */
export async function fetchCommunityPluginCatalog(): Promise<
  GithubImportResult<ObsidianCatalogEntry[]>
> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(COMMUNITY_PLUGINS_RAW_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return {
        ok: false,
        error: `Obsidian index fetch failed (${response.status})`,
      };
    }

    const raw = (await response.json()) as unknown;
    if (!Array.isArray(raw)) {
      return { ok: false, error: "Obsidian index returned invalid data" };
    }

    const entries = raw
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" && item !== null,
      )
      .map((item) => ({
        id: String(item.id ?? ""),
        name: String(item.name ?? item.id ?? ""),
        author: String(item.author ?? "Community"),
        description: String(item.description ?? ""),
        repo: String(item.repo ?? ""),
      }))
      .filter((entry) => entry.id.length > 0 && entry.name.length > 0);

    if (entries.length === 0) {
      return { ok: false, error: "Obsidian index was empty" };
    }

    return { ok: true, data: entries };
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof DOMException && e.name === "AbortError"
          ? "Obsidian index timed out"
          : e instanceof Error
            ? e.message
            : "Failed to fetch the Obsidian plugin index",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function importPluginFromGithubUrl(
  url: string,
): Promise<GithubImportResult<Plugin>> {
  const repo = parseGithubRepo(url);
  const manifestUrls = [
    toGithubRawUrl(url),
    url.endsWith("manifest.json") ? toGithubRawUrl(url) : null,
    url.replace(/\/$/, "") ? `${url.replace(/\/$/, "")}/manifest.json` : null,
    repo ? `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/master/manifest.json` : null,
    repo ? `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/main/package.json` : null,
    repo ? `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/master/package.json` : null,
  ].filter(Boolean) as string[];

  for (const manifestUrl of [...new Set(manifestUrls)]) {
    const result = await fetchGithubText(manifestUrl);
    if (!result.ok) continue;

    try {
      const manifest = JSON.parse(result.data) as {
        id?: string;
        name?: string;
        description?: string;
        author?: string;
        version?: string;
      };

      if (!manifest.id && !manifest.name) continue;

      const id = (manifest.id || manifest.name || "custom-plugin")
        .toLowerCase()
        .replace(/\s+/g, "-");

      return {
        ok: true,
        data: {
          id,
          name: manifest.name || id,
          description: manifest.description || `Imported from GitHub (${manifest.version || "latest"})`,
          author: manifest.author || "Community",
          downloads: "GitHub",
          active: false,
          category: "Editor",
        },
      };
    } catch {
      continue;
    }
  }

  if (repo) {
    const repoResult = await fetchGithubJson<{
      name?: string;
      full_name?: string;
      description?: string | null;
      owner?: { login?: string };
      stargazers_count?: number;
      html_url?: string;
      license?: { spdx_id?: string; name?: string } | null;
    }>(`https://api.github.com/repos/${repo.owner}/${repo.repo}`);

    if (repoResult.ok) {
      const repoInfo = repoResult.data;
      const id = (repoInfo.name || repo.repo)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const stars = repoInfo.stargazers_count ?? 0;
      const downloads = stars >= 1000 ? `${Math.round(stars / 1000)}K stars` : `${stars} stars`;
      const license = repoInfo.license?.spdx_id || repoInfo.license?.name;

      return {
        ok: true,
        data: {
          id,
          name: repoInfo.name || repo.repo,
          description:
            repoInfo.description ||
            `Imported GitHub repository${license ? ` (${license})` : ""}.`,
          author: repoInfo.owner?.login || repo.owner,
          downloads,
          active: false,
          category: repo.repo.toLowerCase().includes("excalidraw") ? "Editor" : "Tech",
        },
      };
    }
  }

  return {
    ok: false,
    error: "Could not import this GitHub repository. Paste a public repo URL, plugin manifest.json, or package.json link.",
  };
}
