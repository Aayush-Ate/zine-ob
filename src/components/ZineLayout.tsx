import React, { useEffect, useRef, useState } from 'react';
import { Note, Plugin } from '../lib/types';
import { motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import 'katex/dist/katex.min.css';
import { render } from 'pele';
import { ParallaxBackground } from './ParallaxBackground';
import { normalizeNoteMarkdown } from '../lib/noteMarkdown';
import { ZineMotionBackdrop } from './ZineMotionBackdrop';
import { noteSchema } from '../lib/sanitizeSchema';
import { useIsDark } from '../lib/theme';

interface ZineLayoutProps {
  note: Note;
  plugins: Plugin[];
  notes?: Note[];
  isStatic?: boolean;
  onShare?: () => void;
  onExport?: () => void;
  onPrint?: () => void;
  pageIndex?: number;
  pageCount?: number;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const PeleChart = ({ code, isDark }: { code: string; isDark: boolean }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setError(null);
    if (!ref.current) return;
    try {
      const { svg: svgString } = render(code);
      setSvg(svgString);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      setSvg(null);
    }
  }, [code]);

  if (error) {
    return (
      <div className="mermaid flex justify-center my-8 rounded-xl border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
        Diagram error: {error.message}
      </div>
    );
  }

  const peleStyle: React.CSSProperties & Record<string, string> = {
    '--pele-bg': 'transparent',
    '--pele-fg': isDark ? '#e5e5e5' : '#111827',
    '--pele-line': isDark ? '#e5e5e5' : '#111827',
  };

  return (
    <div
      className="pele mermaid flex justify-center my-8"
      ref={ref}
      style={peleStyle}
      dangerouslySetInnerHTML={{ __html: svg ?? '' }}
    />
  );
};

const DataviewBlock = ({ notes }: { notes: Note[] }) => (
  <div className="my-8 overflow-hidden rounded-xl border border-line bg-bg/40">
    <div className="border-b border-line px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-muted">Dataview · local notes</div>
    <table className="w-full border-collapse text-sm"><thead className="border-b border-line bg-bg/60"><tr><th className="px-4 py-3 text-left">Note</th><th className="px-4 py-3 text-left">Updated</th><th className="px-4 py-3 text-left">Tags</th></tr></thead><tbody>{notes.slice(0, 20).map((item) => <tr key={item.id} className="border-b border-line/50 last:border-0"><td className="px-4 py-3 font-medium">{item.title}</td><td className="px-4 py-3 text-muted">{item.date}</td><td className="px-4 py-3 text-muted">{item.tags.filter((tag) => tag !== "Draft").join(", ") || "—"}</td></tr>)}</tbody></table>
  </div>
);

const KanbanBlock = ({ code }: { code: string }) => {
  const columns = code.split(/^##\s+/m).slice(1).map((section) => {
    const [title, ...lines] = section.split("\n");
    return { title: title.trim() || "Board", items: lines.filter((line) => /^\s*(?:[-*]|\d+\.)\s+/.test(line)).map((line) => line.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").replace(/^\[[ xX]\]\s*/, "")) };
  });
  const fallback = columns.length ? columns : [{ title: "Backlog", items: code.split("\n").filter(Boolean) }];
  return <div className="my-8 grid gap-4 md:grid-cols-3">{fallback.map((column) => <div key={column.title} className="rounded-xl border border-line bg-bg/40 p-4"><h3 className="!mt-0 !text-base">{column.title}</h3><div className="space-y-2">{(column.items.length ? column.items : ["No cards yet"]).map((item, index) => <div key={`${item}-${index}`} className="rounded-lg border border-line bg-paper px-3 py-2 text-sm">{item}</div>)}</div></div>)}</div>;
};

const formatRelativeTime = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMs = d.getTime() - Date.now();
  const diffSec = Math.round(diffMs / 1000);

  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(Math.round(diffSec), "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, "hour");
  const diffDay = Math.round(diffHr / 24);
  return rtf.format(diffDay, "day");
};

export const ZineLayout: React.FC<ZineLayoutProps> = ({ 
  note, 
  plugins, 
  notes = [note],
  isStatic = false,
  onShare,
  onExport,
  onPrint,
  pageIndex,
  pageCount,
  onPreviousPage,
  onNextPage,
  containerRef
}) => {
  const readingTime = Math.ceil(note.content.split(/\s+/).length / 200);
  const editedAgo = formatRelativeTime(note.updatedAt);
  const isMermaidEnabled = plugins.find(p => p.id === 'mermaid-diagrams')?.active;
  // Math renders unconditionally (Obsidian behavior); plugin flag kept for possible future gating.
  const isMathEnabled = plugins.find(p => p.id === 'mathjax')?.active ?? true;

  const isEditorial = note.layoutType === 'editorial';
  const isDark = useIsDark(note.id);

  const renderContent = () => {
    return (
      <div className={`markdown-body zine-body ${isEditorial ? 'layout-editorial' : 'layout-minimal'}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex, rehypeRaw, [rehypeSanitize, noteSchema]]}
          components={{
            h1: ({ children }) => <h1 className={`${isEditorial ? 'text-6xl text-center mb-12' : 'text-3xl text-left mb-6'} font-serif font-bold mt-12 text-ink`}>{children}</h1>,
            h2: ({ children }) => <h2 className={`${isEditorial ? 'text-3xl text-center mb-8' : 'text-2xl text-left mb-4'} font-serif font-bold mt-10 text-ink`}>{children}</h2>,
            h3: ({ children }) => <h3 className={`${isEditorial ? 'text-2xl mb-6' : 'text-xl mb-3'} font-serif font-bold mt-8 text-ink`}>{children}</h3>,
            p: ({ children }) => <p className={`${isEditorial ? 'text-lg text-center leading-relaxed' : 'text-base text-left leading-normal'} mb-6 text-ink/80`}>{children}</p>,
            ul: ({ children }) => <ul className={`list-disc pl-6 mb-6 space-y-2 text-ink/80 ${isEditorial ? 'flex flex-col items-center' : ''}`}>{children}</ul>,
            ol: ({ children }) => <ol className={`list-decimal pl-6 mb-6 space-y-2 text-ink/80 ${isEditorial ? 'flex flex-col items-center' : ''}`}>{children}</ol>,
            li: ({ children }) => <li className="leading-relaxed">{children}</li>,
            blockquote: ({ children }) => (
              <blockquote className={`${isEditorial ? 'text-xl text-center border-y border-x-0 py-8 px-0' : 'border-l-4 pl-6 py-2'} border-accent my-12 italic text-ink/70 bg-accent/5 rounded-lg`}>
                {children}
              </blockquote>
            ),
            code: ({ node, inline, className, children, ...props }: any) => {
              const match = /language-(\w+)/.exec(className || '');
              const codeString = String(children).replace(/\n$/, '');
              
              if (!inline && match && match[1] === 'mermaid' && isMermaidEnabled) {
                return <PeleChart code={codeString} isDark={isDark} />;
              }

              if (!inline && match && match[1] === 'dataview' && plugins.some((plugin) => plugin.id === 'dataview' && plugin.active)) {
                return <DataviewBlock notes={notes} />;
              }

              if (!inline && match && match[1] === 'kanban' && plugins.some((plugin) => plugin.id === 'kanban' && plugin.active)) {
                return <KanbanBlock code={codeString} />;
              }

              if (!inline && match) {
                return (
                  <div className="my-8 rounded-xl overflow-hidden shadow-lg border border-line">
                    <SyntaxHighlighter
                      style={vscDarkPlus as any}
                      language={match[1]}
                      PreTag="div"
                      {...props}
                    >
                      {codeString}
                    </SyntaxHighlighter>
                  </div>
                );
              }

              // Check if it's a short single-line code that should be inline-style
              const isShortCode = !codeString.includes('\n') && codeString.length < 50;
              
              if (inline || isShortCode) {
                return (
                  <code className="bg-accent/10 px-1.5 py-0.5 rounded font-mono text-xs text-accent whitespace-nowrap" {...props}>
                    {children}
                  </code>
                );
              }

              return (
                <pre className="bg-ink/5 border border-line/50 text-ink px-4 py-3 rounded-lg font-mono text-sm overflow-x-auto my-4 shadow-md">
                  <code className={className} {...props}>
                    {children}
                  </code>
                </pre>
              );
            },
            hr: () => <hr className="my-12 border-line" />,
            table: ({ children }) => (
              <div className="overflow-x-auto my-6">
                <table className="w-full border-collapse text-sm">
                  {children}
                </table>
              </div>
            ),
            thead: ({ children }) => <thead className="bg-bg/50 border-b border-line">{children}</thead>,
            tbody: ({ children }) => <tbody>{children}</tbody>,
            tr: ({ children }) => <tr className="border-b border-line/50">{children}</tr>,
            a: ({ href, children }) => (
              <a 
                href={href} 
                className="text-accent underline hover:opacity-80 transition-opacity"
              >
                {children}
              </a>
            ),
            td: ({ children }) => <td className="px-4 py-3 text-ink/80">{children}</td>,
            img: ({ src, alt }) => (
              <div className="my-12 flex flex-col items-center">
                <img 
                  src={src} 
                  alt={alt} 
                  className="rounded-2xl shadow-2xl max-w-full h-auto border border-line"
                  referrerPolicy="no-referrer"
                />
                {alt && <span className="mt-4 text-xs text-muted italic font-serif">{alt}</span>}
              </div>
            ),
          }}
        >
          {normalizeNoteMarkdown(note.content)}
        </ReactMarkdown>
      </div>
    );
  };

  const HeaderTag = isStatic ? 'header' : motion.header;
  const MainTag = isStatic ? 'main' : motion.main;

  return (
    <div className="cartesian-reading-surface relative min-h-full">
      <ZineMotionBackdrop seed={note.title.length + 3} isDark={isDark} />
      <ParallaxBackground note={note} containerRef={containerRef} />
      <div className={`cartesian-page relative mx-auto transition-all duration-700 ${isEditorial ? (isStatic ? 'max-w-5xl' : 'max-w-4xl') : (isStatic ? 'max-w-4xl' : 'max-w-3xl')}`}>
        <div className="cartesian-page-rule cartesian-page-rule-top" />
        <div className={`relative z-10 mx-auto transition-all duration-700 ${isEditorial ? (isStatic ? 'py-16 px-16' : 'py-24 px-12') : (isStatic ? 'py-10 px-12' : 'py-12 px-8')}`}>
        {/* Header Metadata */}
        <HeaderTag 
          {...(!isStatic ? {
            initial: { opacity: 0, y: 20 },
            animate: { opacity: 1, y: 0 }
          } : {})}
          className={`cartesian-note-header mb-16 ${isEditorial ? 'text-center' : 'text-left'}`}
        >
          <div className={`cartesian-kicker flex items-center gap-3 mb-6 text-[10px] font-bold uppercase tracking-[0.3em] text-accent ${isEditorial ? 'justify-center' : ''}`}>
            <span>{note.date}</span>
            <span className="w-1 h-1 rounded-full bg-accent/30" />
            <span>{readingTime} min read</span>
            {editedAgo && (
              <>
                <span className="w-1 h-1 rounded-full bg-accent/30" />
                <span className="text-accent/80">Edited {editedAgo}</span>
              </>
            )}
          </div>
          
          <h1 className={`${isEditorial ? 'text-4xl md:text-5xl mb-8' : 'text-3xl mb-4'} cartesian-title font-serif font-bold text-ink leading-tight`}>
            {note.title}
          </h1>
          
          <div className={`flex flex-wrap gap-2 ${isEditorial ? 'justify-center' : ''}`}>
            {note.tags.filter(tag => tag !== "Draft").map(tag => (
              <span key={tag} className="cartesian-tag px-3 py-1 bg-accent/5 text-accent text-[10px] font-bold uppercase tracking-widest rounded-full border border-accent/10">
                #{tag}
              </span>
            ))}
          </div>
        </HeaderTag>

        {/* Content */}
        <MainTag
          {...(!isStatic ? {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            transition: { delay: 0.2 }
          } : {})}
        >
          {renderContent()}
        </MainTag>

        {(onPreviousPage || onNextPage) && (
          <div className="cartesian-page-controls" aria-label="Note navigation">
            <button type="button" onClick={onPreviousPage} disabled={!onPreviousPage} aria-label="Previous note">
              ← PREVIOUS
            </button>
            <span>{String((pageIndex ?? 0) + 1).padStart(2, '0')} / {String(pageCount ?? 0).padStart(2, '0')}</span>
            <button type="button" onClick={onNextPage} disabled={!onNextPage} aria-label="Next note">
              NEXT →
            </button>
          </div>
        )}

        {/* Footer */}
        <footer className={`cartesian-note-footer mt-24 pt-12 border-t border-line flex flex-col gap-8 no-print ${isEditorial ? 'items-center text-center' : ''}`}>
          <div className="flex items-center gap-4">
            <div className="cartesian-mark w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center text-accent font-serif text-xl italic">
              Z/
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-ink">zine-ob</p>
              <p className="text-xs text-muted">Crafted with precision.</p>
            </div>
          </div>
          
          <div className="flex gap-6">
            <button 
              type="button"
              onClick={(e) => {
                e.preventDefault();
                console.log('Share clicked');
                onShare?.();
              }}
              className="text-[10px] font-bold uppercase tracking-widest text-muted hover:text-accent transition-colors cursor-pointer"
            >
              Share
            </button>
            <button 
              type="button"
              onClick={(e) => {
                e.preventDefault();
                console.log('Export clicked');
                onExport?.();
              }}
              className="text-[10px] font-bold uppercase tracking-widest text-muted hover:text-accent transition-colors cursor-pointer"
            >
              Export
            </button>
            <button 
              type="button"
              onClick={(e) => {
                e.preventDefault();
                console.log('Print clicked');
                onPrint?.();
              }}
              className="text-[10px] font-bold uppercase tracking-widest text-muted hover:text-accent transition-colors cursor-pointer"
            >
              Print
            </button>
          </div>
        </footer>
          <div className="cartesian-page-rule cartesian-page-rule-bottom" />
          <div className="cartesian-page-caption" aria-hidden="true">ZINE/OB · LOCAL KNOWLEDGE SYSTEM</div>
        </div>
      </div>
    </div>
  );
};
