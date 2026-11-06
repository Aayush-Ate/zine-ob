import React, { useRef } from 'react';
import { Note, SidebarSection } from '../lib/types';
import { 
  Folder, 
  Printer, 
  Edit3, 
  Eye, 
  Columns, 
  Search,
  MoreVertical,
  Download,
  Moon,
  Sun,
  Share2
} from 'lucide-react';

interface NoteHeaderProps {
  note: Note;
  activeSection: SidebarSection;
  viewMode: "edit" | "preview" | "both";
  onViewModeChange: (mode: "edit" | "preview" | "both") => void;
  onPrint: () => void;
  onSearch: () => void;
  onNavigateToSection: (section: SidebarSection) => void;
  onExportPDF: (theme: "light" | "dark") => void;
  onExportHtml: (theme: "light" | "dark") => void;
  onShare: () => void;
  currentTheme: "light" | "dark" | string;
  onToggleTheme: () => void;
}

export const NoteHeader: React.FC<NoteHeaderProps> = ({
  note,
  activeSection,
  viewMode,
  onViewModeChange,
  onPrint,
  onSearch,
  onNavigateToSection,
  onExportPDF,
  onExportHtml,
  onShare,
  currentTheme,
  onToggleTheme,
}) => {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = React.useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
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

  const getBreadcrumbs = () => {
    const breadcrumbs = ['Library', note.noteType === 'drawing' ? 'Drawings' : 'Notes'];
    return breadcrumbs.join(' > ');
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <div className="h-14 border-b border-line bg-paper flex items-center justify-between px-6 shrink-0">
      {/* Left side: Title and breadcrumb */}
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="flex flex-col justify-center min-w-0 flex-1">
          <h1 className="font-semibold text-ink truncate">
            {note.title || 'Untitled Note'}
          </h1>
          
          <div className="text-xs text-muted">
            {breadcrumbs}
          </div>
        </div>
      </div>

      {/* Right side: Action buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={onPrint}
          className="p-2 rounded-lg hover:bg-bg transition-colors text-muted hover:text-ink"
          title="Print"
        >
          <Printer size={16} />
        </button>

        <div className="flex items-center bg-muted/10 rounded-lg p-1">
          <button
            onClick={() => onViewModeChange('edit')}
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              viewMode === 'edit' 
                ? 'bg-accent text-white' 
                : 'text-muted hover:text-ink'
            }`}
            title="Write mode"
          >
            <Edit3 size={14} className="inline mr-1" />
            Write
          </button>
          
          <button
            onClick={() => onViewModeChange('preview')}
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              viewMode === 'preview' 
                ? 'bg-accent text-white' 
                : 'text-muted hover:text-ink'
            }`}
            title="Read mode"
          >
            <Eye size={14} className="inline mr-1" />
            Read
          </button>
          
          <button
            onClick={() => onViewModeChange('both')}
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
              viewMode === 'both' 
                ? 'bg-accent text-white' 
                : 'text-muted hover:text-ink'
            }`}
            title="Split mode"
          >
            <Columns size={14} className="inline mr-1" />
            Split
          </button>
        </div>

        <button
          onClick={onSearch}
          className="p-2 rounded-lg hover:bg-bg transition-colors text-muted hover:text-ink"
          title="Search"
        >
          <Search size={16} />
        </button>

        <div className="relative" ref={moreMenuRef}>
          <button
            onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
            className={`p-2 transition-colors ${isMoreMenuOpen ? "text-accent" : "text-muted hover:text-ink"}`}
          >
            <MoreVertical size={18} />
          </button>

          {isMoreMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-paper border border-line rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="p-2 space-y-1">
                <button
                  onClick={onToggleTheme}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  {currentTheme === "light" ? (
                    <Moon size={16} />
                  ) : (
                    <Sun size={16} />
                  )}
                  <span>
                    {currentTheme === "light" ? "Dark Mode" : "Light Mode"}
                  </span>
                </button>

                <div className="h-px bg-line my-1" />

                <button
                  onClick={() => {
                    onExportPDF(currentTheme === "dark" ? "dark" : "light");
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  <Download size={16} />
                  <span>Export PDF (Match Theme)</span>
                </button>

                <button
                  onClick={() => onExportHtml(currentTheme === "dark" ? "dark" : "light")}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  <Download size={16} />
                  <span>Export HTML (Match Theme)</span>
                </button>

                <button
                  onClick={() => onShare()}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  <Share2 size={16} />
                  <span>Share</span>
                </button>

                <div className="h-px bg-line my-1" />

                <button
                  onClick={() => {
                    onExportPDF("dark");
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  <Download size={16} />
                  <span>Export PDF (Dark)</span>
                </button>

                <button
                  onClick={() => {
                    onExportPDF("light");
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-bg rounded-lg transition-colors"
                >
                  <Download size={16} />
                  <span>Export PDF (Light)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
