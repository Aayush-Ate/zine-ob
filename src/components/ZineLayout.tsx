import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { PrismAsyncLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight, vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import 'katex/dist/katex.min.css';
import { render } from 'pele';
import { Note, Plugin, Vault } from '../lib/types';
import { splitFrontmatter } from '../lib/frontmatter';
import { NOTE_LINK, findAttachment, noteFinder, remarkObsidian, wikiLinks } from '../lib/obsidian';
import { normalizeNoteMarkdown } from '../lib/noteMarkdown';
import { noteSchema } from '../lib/sanitizeSchema';
import { isDarkColor, useIsDark } from '../lib/theme';
import { ParallaxBackground } from './ParallaxBackground';

interface ZineLayoutProps {
  note: Note;
  notes: Note[];
  vault?: Vault;
  attachments: string[];
  plugins: Plugin[];
  onOpenLink: (target: string) => void;
  onSelectNote: (id: string) => void;
  onShare: () => void;
  onExport: () => void;
  onPrint: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

/** Give boxes with their own fill a label colour that reads on it, in any theme. */
const legible = (svg: string) => {
  const style = getComputedStyle(document.documentElement);
  const paper = style.getPropertyValue("--paper").trim() || "#ffffff";
  const ink = style.getPropertyValue("--ink").trim() || "#1a1a1a";
  return svg.replace(/(style="[^"]*fill:(#[0-9a-f]{3,6})\b[^"]*"\/>\s*<text class="pele-label")(?![^>]*fill)/gi, (_, head, fill) =>
    `${head} fill="${isDarkColor(fill) ? paper : ink}"`);
};

const PeleChart = ({ code }: { code: string }) => {
  const result = useMemo(() => {
    try {
      return { svg: legible(render(code).svg) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }, [code]);

  if (result.error !== undefined) {
    return (
      <figure className="diagram-error">
        <figcaption>This diagram could not be drawn: {result.error}</figcaption>
        <pre>{code}</pre>
      </figure>
    );
  }
  return <div className="pele mermaid" dangerouslySetInnerHTML={{ __html: result.svg ?? '' }} />;
};

const DataviewBlock = ({ notes }: { notes: Note[] }) => (
  <table>
    <thead><tr><th>Note</th><th>Updated</th><th>Tags</th></tr></thead>
    <tbody>
      {notes.slice(0, 20).map((item) => (
        <tr key={item.id}><td>{item.title}</td><td>{item.date}</td><td>{item.tags.join(', ')}</td></tr>
      ))}
    </tbody>
  </table>
);

const KanbanBlock = ({ code }: { code: string }) => {
  const items = (lines: string[]) =>
    lines.filter((line) => line.trim()).map((line) => line.replace(/^\s*(?:[-*]|\d+\.)\s+(?:\[[ xX]\]\s*)?/, ''));
  const columns = code.split(/^##\s+/m).slice(1).map((section) => {
    const [title, ...lines] = section.split('\n');
    return { title: title.trim() || 'Board', items: items(lines) };
  });
  return (
    <div className="kanban">
      {(columns.length ? columns : [{ title: 'Backlog', items: items(code.split('\n')) }]).map((column) => (
        <section key={column.title}>
          <h4>{column.title}</h4>
          {column.items.map((item, index) => <div key={index}>{item}</div>)}
        </section>
      ))}
    </div>
  );
};

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

function editedAgo(iso: string) {
  let value = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, size] of [['second', 60], ['minute', 60], ['hour', 24], ['day', 30], ['month', 12]] as const) {
    if (Math.abs(value) < size) return relativeTime.format(Math.round(value), unit);
    value /= size;
  }
  return relativeTime.format(Math.round(value), 'year');
}

export const ZineLayout: React.FC<ZineLayoutProps> = ({
  note, notes, vault, attachments, plugins, onOpenLink, onSelectNote, onShare, onExport, onPrint, containerRef,
}) => {
  const isDark = useIsDark();
  const isEditorial = note.layoutType === 'editorial';
  // Typing stays responsive in long notes: the page catches up when it can.
  const content = useDeferredValue(note.content);
  const { body, repeatsTitle } = useMemo(() => {
    const text = splitFrontmatter(content).body;
    const heading = text.match(/^\s*#\s+(.+)/)?.[1].trim().toLowerCase();
    return { body: normalizeNoteMarkdown(text), repeatsTitle: heading === note.title.trim().toLowerCase() };
  }, [content, note.title]);
  const minutes = Math.max(1, Math.ceil(body.split(/\s+/).length / 200));

  const active = (id: string) => Boolean(plugins.find((plugin) => plugin.id === id)?.active);
  const mermaid = active('mermaid-diagrams');
  const dataview = active('dataview');
  const kanban = active('kanban');

  const article = useMemo(() => (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath, remarkObsidian]}
      // KaTeX runs last: sanitising its output would delete the SVG roots, arrows and braces.
      rehypePlugins={[rehypeRaw, [rehypeSanitize, noteSchema], rehypeKatex]}
      components={{
        pre: ({ children }) => <>{children}</>,
        code: ({ className, children, node }: any) => {
          const code = String(children).replace(/\n$/, '');
          const language = /language-([\w+#-]+)/.exec(className || '')?.[1];
          // Fenced code always spans a line of its own; inline code never does.
          if (!language && node?.position?.start.line === node?.position?.end.line) return <code>{children}</code>;
          if (language === 'mermaid' && mermaid) return <PeleChart code={code} />;
          if (language === 'dataview' && dataview) return <DataviewBlock notes={notes.filter((item) => item.vaultId === note.vaultId)} />;
          if (language === 'kanban' && kanban) return <KanbanBlock code={code} />;
          return (
            <SyntaxHighlighter
              language={language ?? 'text'}
              style={isDark ? vscDarkPlus : oneLight}
              customStyle={{ background: 'var(--code)', margin: 0, padding: '1rem 1.15rem', fontSize: 13, textShadow: 'none' }}
              codeTagProps={{ style: { fontFamily: 'var(--font-mono)', background: 'none', textShadow: 'none' } }}
            >
              {code}
            </SyntaxHighlighter>
          );
        },
        table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
        a: ({ href = '', children }) =>
          href.startsWith(NOTE_LINK) ? (
            <a href={href} className="wikilink" onClick={(event) => {
              event.preventDefault();
              onOpenLink(decodeURIComponent(href.slice(NOTE_LINK.length)));
            }}>{children}</a>
          ) : (
            <a href={href} onClick={(event) => {
              // Plain relative links to notes, as in [text](other.md).
              if (/^[a-z][\w+.-]*:/i.test(href)) return;
              event.preventDefault();
              if (href.startsWith('#')) document.getElementById(`user-content-${href.slice(1)}`)?.scrollIntoView({ block: 'center' });
              else onOpenLink(decodeURIComponent(href));
            }}>{children}</a>
          ),
        img: ({ src = '', alt, width }: any) => {
          if (/^(https?|data|blob):/i.test(src)) return <img src={src} alt={alt ?? ''} width={width} loading="lazy" />;
          const path = vault && findAttachment(src, note.path, attachments);
          if (!path) return <span className="missing">Image not found: {src}</span>;
          return <img src={convertFileSrc(`${vault.dir}/${path}`)} alt={alt ?? ''} width={width} loading="lazy" />;
        },
      }}
    >
      {body}
    </ReactMarkdown>
    // Other notes only matter to dataview blocks; retyping one should not redraw this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [body, isDark, mermaid, dataview, kanban, vault, attachments, note.id, onOpenLink]);

  const [backlinks, setBacklinks] = useState<Note[]>([]);
  const settledNotes = useDeferredValue(notes);
  useEffect(() => {
    const find = noteFinder(settledNotes);
    setBacklinks(settledNotes.filter((other) =>
      other.vaultId === note.vaultId && other.id !== note.id &&
      wikiLinks(other).some((target) => find(target, other.vaultId)?.id === note.id)));
  }, [settledNotes, note.id, note.vaultId]);

  return (
    <div className="page-surface">
      <ParallaxBackground note={note} containerRef={containerRef} />
      <article className={`page ${isEditorial ? 'page-editorial' : ''}`}>
        <header className="page-header">
          <p className="page-kicker">
            <span>{note.date}</span><span>{minutes} min read</span><span>Edited {editedAgo(note.updatedAt)}</span>
          </p>
          {!repeatsTitle && <h1>{note.title}</h1>}
          {note.tags.length > 0 && (
            <p className="page-tags">{note.tags.map((tag) => <span key={tag}>#{tag}</span>)}</p>
          )}
        </header>

        <div className="zine-body">{article}</div>

        {backlinks.length > 0 && (
          <nav className="backlinks" aria-label="Notes that link here">
            <h2>{backlinks.length === 1 ? '1 note links here' : `${backlinks.length} notes link here`}</h2>
            {backlinks.map((other) => (
              <button key={other.id} type="button" onClick={() => onSelectNote(other.id)}>
                {other.title}<small>{other.path.split('/').slice(0, -1).join(' / ')}</small>
              </button>
            ))}
          </nav>
        )}

        <footer className="page-footer">
          <span className="page-mark" aria-hidden="true">Z/</span>
          <span className="flex-1"><b>zine-ob</b></span>
          <button type="button" onClick={onShare}>Save a copy</button>
          <button type="button" onClick={onExport}>Export PDF</button>
          <button type="button" onClick={onPrint}>Print</button>
        </footer>
      </article>
    </div>
  );
};
