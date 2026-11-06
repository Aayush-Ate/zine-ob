import React, { useEffect, useMemo, useState } from 'react';
import { Note, Plugin } from '../lib/types';
import SimpleMDE from "react-simplemde-editor";
import "easymde/dist/easymde.min.css";
import { ChevronDown, ChevronUp, Palette, Layout, X } from 'lucide-react';
import { getPluginToolbarActions } from '../lib/pluginFeatures';

interface NoteEditorProps {
  note: Note;
  onUpdate: (updatedNote: Note) => void;
  plugins: Plugin[];
}

export const NoteEditor: React.FC<NoteEditorProps> = ({ note, onUpdate, plugins }) => {
  const [isToolbarOpen, setIsToolbarOpen] = useState(true);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [mdeInstance, setMdeInstance] = useState<any>(null);
  const isVimEnabled = plugins.find(p => p.id === 'vim-mode')?.active;

  useEffect(() => {
    if (!mdeInstance) return;
    const cm = mdeInstance.codemirror;
    // When switching notes or re-mounting, ensure keyboard navigation works immediately.
    const t = window.setTimeout(() => {
      try {
        cm?.focus();
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, [mdeInstance, note.id]);

  const highlightColors = [
    { name: 'Yellow', value: 'bg-yellow-500/30 dark:bg-yellow-400/40', type: 'highlight' },
    { name: 'Green', value: 'bg-green-500/30 dark:bg-green-400/40', type: 'highlight' },
    { name: 'Blue', value: 'bg-blue-500/30 dark:bg-blue-400/40', type: 'highlight' },
    { name: 'Pink', value: 'bg-pink-500/30 dark:bg-pink-400/40', type: 'highlight' },
    { name: 'Purple', value: 'bg-purple-500/30 dark:bg-purple-400/40', type: 'highlight' },
    { name: 'Underline', value: 'underline decoration-accent decoration-2 underline-offset-4', type: 'underline' },
    { name: 'None', value: '', type: 'none' },
  ];

  const applyStyle = (color: string, type: string) => {
    if (!mdeInstance) return;
    const cm = mdeInstance.codemirror;
    const selection = cm.getSelection();
    
    if (selection) {
      if (type === 'highlight') {
        cm.replaceSelection(`<mark class="${color}">${selection}</mark>`);
      } else if (type === 'underline') {
        cm.replaceSelection(`<u>${selection}</u>`);
      } else {
        // Remove tags (basic version)
        const cleaned = selection
          .replace(/<mark class=".*?">(.*?)<\/mark>/g, '$1')
          .replace(/<u>(.*?)<\/u>/g, '$1');
        cm.replaceSelection(cleaned);
      }
    }
    setIsColorPickerOpen(false);
  };

  // Build toolbar dynamically from plugins
  const toolbarItems = useMemo(() => {
    const baseToolbar = [
      "bold", "italic", "heading", "|",
      "quote", "unordered-list", "ordered-list", "|",
      "link", "image", "table", "|",
      "preview", "side-by-side", "fullscreen", "|",
      "guide"
    ];

    // Add plugin toolbar actions
    const pluginButtons: any[] = getPluginToolbarActions(
      plugins.filter((plugin) => plugin.active).map((plugin) => plugin.id),
    );
    plugins.filter(p => p.active && p.toolbarActions?.length).forEach(plugin => {
      plugin.toolbarActions?.forEach(action => {
        pluginButtons.push({
          name: action.name,
          action: action.action,
          className: action.className || "",
          title: action.title || action.name,
        });
      });
    });

    // Add separator and plugin buttons if any exist
    if (pluginButtons.length > 0) {
      return [
        ...baseToolbar,
        "|",
        ...pluginButtons.map((btn, i) => ({
          name: `plugin-${i}`,
          action: function customAction(editor: any) {
            btn.action(editor);
          },
          className: btn.className,
          title: btn.title,
        }))
      ];
    }

    return baseToolbar;
  }, [isVimEnabled, plugins]);

  const options = useMemo(() => {
    return {
      autofocus: true,
      spellChecker: false,
      status: false,
      minHeight: "0",
      placeholder: "Start writing your zine...",
      vimMode: isVimEnabled,
      toolbar: toolbarItems,
    };
  }, [isVimEnabled, toolbarItems]);

  return (
    <div className="flex flex-col h-full bg-paper overflow-hidden relative">
      {/* Editor Content */}
      <div
        className={`flex-1 min-h-0 custom-mde ${!isToolbarOpen ? 'hide-toolbar' : ''}`}
        onMouseDown={(event) => {
          if ((event.target as Element).closest("button, a, input, .editor-toolbar")) return;
          try {
            mdeInstance?.codemirror?.focus?.();
          } catch {}
        }}
      >
        <SimpleMDE
          value={note.content}
          onChange={(value) => onUpdate({ ...note, content: value })}
          options={options as any}
          getMdeInstance={(instance) => setMdeInstance(instance)}
        />
      </div>

      {/* Bottom Metadata Bar */}
      <div className="min-h-12 border-t border-line flex flex-wrap items-center justify-between gap-3 px-4 py-2 bg-bg/30 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsToolbarOpen(!isToolbarOpen)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted transition-colors hover:bg-paper hover:text-ink"
            title={isToolbarOpen ? "Hide toolbar" : "Show toolbar"}
          >
            {isToolbarOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {isToolbarOpen ? "Toolbar" : "Show toolbar"}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsColorPickerOpen(!isColorPickerOpen)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${isColorPickerOpen ? 'border-accent bg-accent text-white' : 'border-line text-muted hover:bg-paper hover:text-ink'}`}
              title="Text highlight and underline"
            >
              <Palette size={13} /> Style
            </button>

            {isColorPickerOpen && (
              <div className="absolute bottom-10 left-0 z-50 flex gap-2 rounded-2xl border border-line bg-paper p-3 shadow-2xl">
                {highlightColors.map(c => (
                  <button
                    key={c.name}
                    onClick={() => applyStyle(c.value, c.type)}
                    className={`h-8 w-8 rounded-lg border border-line/50 ${c.type === 'underline' ? 'flex items-center justify-center bg-bg' : (c.value || 'bg-bg')} hover:scale-110 transition-transform`}
                    title={c.name}
                  >
                    {c.type === 'underline' && <span className="font-bold underline decoration-accent">U</span>}
                    {c.type === 'none' && <X size={12} className="text-muted" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mx-1 h-4 w-px bg-line" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Layout</span>
          <div className="flex gap-1">
            {(['editorial', 'minimal'] as const).map((type) => (
              <button
                key={type}
                onClick={() => onUpdate({ ...note, layoutType: type })}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-2 ${
                  note.layoutType === type 
                    ? 'bg-accent text-bg shadow-md scale-105' 
                    : 'text-muted hover:bg-ink/5 hover:text-ink'
                }`}
              >
                <Layout size={12} />
                {type}
              </button>
            ))}
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Date</span>
            <span className="text-[10px] font-mono text-ink">{note.date}</span>
          </div>
          <div className="w-px h-4 bg-line" />
          <div className="text-[10px] font-mono text-muted">
            {note.content.length} chars // {note.content.split('\n').length} lines
          </div>
        </div>
      </div>
    </div>
  );
};
