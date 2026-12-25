import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  FileText,
  Globe,
  Loader2,
  ExternalLink,
  Cpu,
  Sparkles,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { excerpt } from "../lib/obsidian";
import { AIProvider, AISettingsConfig, Note } from "../lib/types";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  notes: Note[];
  onSelectNote: (id: string) => void;
  onNavigateToSettings: () => void;
  aiSettings: AISettingsConfig;
  onUpdateAiSettings: (settings: AISettingsConfig) => void;
}

interface AISearchResult {
  text: string;
  sources: { uri: string; title: string }[];
}

type SearchMode = "files" | "ai";

const Highlight: React.FC<{ text: string; query: string }> = ({
  text,
  query,
}) => {
  if (!query.trim()) return <>{text}</>;
  const pattern = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${pattern})`, "gi"));
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === query.trim().toLowerCase() ? (
          <span
            key={`${part}-${index}`}
            className="bg-accent/20 text-accent rounded px-0.5"
          >
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
};

function providerLabel(provider: AIProvider) {
  if (provider === "ollama") return "Ollama";
  if (provider === "openrouter") return "OpenRouter API";
  return "Gemini API";
}

function providerIcon(provider: AIProvider) {
  if (provider === "ollama") return <Cpu size={12} />;
  if (provider === "openrouter") return <Zap size={12} />;
  return <Sparkles size={12} />;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  notes,
  onSelectNote,
  onNavigateToSettings,
  aiSettings,
  onUpdateAiSettings,
}) => {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<SearchMode>("files");
  const [aiResult, setAiResult] = useState<AISearchResult | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 100);
      return;
    }
    setQuery("");
    setMode("files");
    setAiResult(null);
    setIsAiLoading(false);
  }, [isOpen]);

  const localResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [...notes]
        .filter((note) => !note.archived)
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.date).getTime() -
            new Date(a.updatedAt || a.date).getTime(),
        )
        .slice(0, 8);
    }

    return notes
      .filter((note) => !note.archived)
      .filter(
        (note) =>
          note.title.toLowerCase().includes(trimmed) ||
          note.content.toLowerCase().includes(trimmed) ||
          note.tags.some((tag) => tag.toLowerCase().includes(trimmed)),
      )
      .sort(
        (left, right) =>
          Number(
            right.title.toLowerCase().includes(trimmed),
          ) - Number(left.title.toLowerCase().includes(trimmed)),
      )
      .slice(0, 24);
  }, [notes, query]);

  const handleAiSearch = async () => {
    if (!query.trim()) return;

    setIsAiLoading(true);
    setAiResult(null);

    try {
      if (aiSettings.provider === "gemini") {
        const apiKey = aiSettings.geminiKey || "";
        if (!apiKey.trim()) {
          throw new Error("Add a Gemini API key in Settings first.");
        }

        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `Search the web and answer this user query clearly: ${query}` }] }],
              tools: [{ google_search: {} }],
            }),
          },
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message ?? "Gemini rejected the request.");

        const candidate = data.candidates?.[0];
        const text =
          candidate?.content?.parts?.map((part: { text?: string }) => part.text ?? "").join("") ||
          "No response available.";
        const sources = (candidate?.groundingMetadata?.groundingChunks ?? [])
          .filter((chunk: any) => chunk.web)
          .map((chunk: any) => ({ uri: chunk.web.uri, title: chunk.web.title || chunk.web.uri }));

        setAiResult({ text, sources });
        return;
      }

      if (aiSettings.provider === "ollama") {
        const response = await fetch(`${aiSettings.ollamaUrl}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "llama3.1",
            prompt: `Answer this question clearly and concisely: ${query}`,
            stream: false,
          }),
        });

        if (!response.ok) {
          throw new Error("Ollama is not reachable at the configured URL.");
        }

        const data = await response.json();
        setAiResult({ text: data.response || "No response available.", sources: [] });
        return;
      }

      const apiKey = aiSettings.openrouterKey || "";
      if (!apiKey.trim()) {
        throw new Error("Add an OpenRouter API key in Settings first.");
      }

      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "meta-llama/llama-3.3-70b-instruct",
            messages: [{ role: "user", content: query }],
          }),
        },
      );

      if (!response.ok) {
        throw new Error("OpenRouter rejected the request.");
      }

      const data = await response.json();
      const text =
        data.choices?.[0]?.message?.content || "No response available.";
      setAiResult({ text, sources: [] });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to perform AI search.";
      setAiResult({ text: message, sources: [] });
    } finally {
      setIsAiLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -12 }}
        className="relative w-full max-w-3xl bg-paper rounded-2xl shadow-2xl border border-line overflow-hidden flex flex-col max-h-[76vh]"
      >
        <div className="flex items-center px-6 py-4 border-b border-line gap-4">
          <Search size={20} className="text-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
                event.preventDefault();
                setMode("ai");
                return;
              }

              if (event.key === "Enter") {
                event.preventDefault();
                if (mode === "ai") {
                  handleAiSearch();
                  return;
                }

                const firstResult = localResults[0];
                if (firstResult) {
                  onSelectNote(firstResult.id);
                  onClose();
                }
              }
            }}
            placeholder={
              mode === "ai"
                ? "Ask AI with Ollama or your API provider..."
                : "Search your files first. Press Cmd+A for AI..."
            }
            className="flex-1 bg-transparent border-none focus:ring-0 text-ink placeholder:text-muted/50 font-sans"
          />
          <button
            onClick={onClose}
            className="p-1 hover:bg-bg rounded-lg transition-colors text-muted"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-4 border-b border-line bg-bg/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode("files")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                mode === "files"
                  ? "bg-accent text-white"
                  : "bg-paper border border-line text-muted hover:text-ink"
              }`}
            >
              File Search
            </button>
            <button
              onClick={() => setMode("ai")}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                mode === "ai"
                  ? "bg-accent text-white"
                  : "bg-paper border border-line text-muted hover:text-ink"
              }`}
            >
              AI Ask
            </button>
          </div>

          {mode === "ai" && (
            <div className="flex flex-wrap gap-2">
              {(["ollama", "gemini", "openrouter"] as AIProvider[]).map(
                (provider) => (
                  <button
                    key={provider}
                    onClick={() =>
                      onUpdateAiSettings({ ...aiSettings, provider })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                      aiSettings.provider === provider
                        ? "bg-accent/10 text-accent border border-accent/30"
                        : "bg-paper border border-line text-muted hover:text-ink"
                    }`}
                  >
                    {providerIcon(provider)}
                    {providerLabel(provider)}
                  </button>
                ),
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 no-scrollbar">
          {mode === "files" ? (
            <div className="space-y-2">
              <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-muted">
                {query.trim() ? "Matching files" : "Recent files"}
              </div>

              {localResults.length === 0 ? (
                <div className="px-4 py-12 text-center text-muted">
                  <p className="text-sm">No matching files yet.</p>
                  <p className="text-xs mt-2">
                    Press Cmd+A if you want to ask AI instead.
                  </p>
                </div>
              ) : (
                localResults.map((note) => (
                  <button
                    key={note.id}
                    onClick={() => {
                      onSelectNote(note.id);
                      onClose();
                    }}
                    className="w-full flex items-start gap-4 px-4 py-3 rounded-xl hover:bg-bg transition-colors text-left group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-white transition-colors">
                      <FileText size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        <Highlight text={note.title} query={query} />
                      </p>
                      <p className="text-[11px] text-muted truncate">
                        <Highlight
                          text={excerpt(note, 110)}
                          query={query}
                        />
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4 p-2">
              <div className="px-3 py-2 rounded-2xl bg-bg/50 border border-line/60">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-[11px] font-bold text-muted">
                      AI Provider
                    </p>
                    <p className="text-sm font-medium text-ink mt-1">
                      {providerLabel(aiSettings.provider)}
                    </p>
                  </div>
                  <button
                    onClick={() => { onNavigateToSettings(); onClose(); }}
                    className="text-[11px] font-bold text-accent hover:underline"
                  >
                    Open Settings
                  </button>
                </div>
                <p className="text-xs text-muted mt-2">
                  Use Ollama locally, or switch to an API-key provider when you
                  want hosted AI.
                </p>
              </div>

              {!query.trim() ? (
                <div className="py-12 text-center text-muted">
                  <p className="text-sm">
                    Ask AI directly from here when you need more than file
                    search.
                  </p>
                  <p className="text-xs mt-2">
                    Press Enter to run the current AI provider.
                  </p>
                </div>
              ) : isAiLoading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted">
                  <Loader2 size={24} className="animate-spin text-accent" />
                  <p className="text-xs font-mono">
                    Running {providerLabel(aiSettings.provider)}...
                  </p>
                </div>
              ) : aiResult ? (
                <div className="px-2 pb-4">
                  <div className="bg-bg/50 rounded-xl p-4 border border-line/50">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-muted mb-3">
                      <Globe size={12} />
                      AI Response
                    </div>
                    <p className="text-sm leading-relaxed text-ink/80 mb-4 whitespace-pre-wrap">
                      {aiResult.text}
                    </p>

                    {aiResult.sources.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-muted">
                          Sources
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {aiResult.sources.map((source, index) => (
                            <a
                              key={`${source.uri}-${index}`}
                              href={source.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-paper border border-line text-[10px] text-muted hover:text-accent hover:border-accent transition-all"
                            >
                              <ExternalLink size={10} />
                              <span className="max-w-[160px] truncate">
                                {source.title}
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm text-muted">
                    Ready to ask AI with {providerLabel(aiSettings.provider)}.
                  </p>
                  <button
                    onClick={handleAiSearch}
                    className="mt-4 primary-button px-6 py-2"
                  >
                    Run AI Search
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-3 bg-bg/50 border-t border-line flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1 text-[10px] text-muted">
              <kbd className="px-1.5 py-0.5 rounded border border-line bg-paper font-sans">
                Cmd+A
              </kbd>
              <span>switch to AI</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted">
              <kbd className="px-1.5 py-0.5 rounded border border-line bg-paper font-sans">
                Enter
              </kbd>
              <span>{mode === "ai" ? "run AI" : "open first file"}</span>
            </div>
          </div>
          <div className="text-[11px] text-muted">
            Default mode: file search
          </div>
        </div>
      </motion.div>
    </div>
  );
};
