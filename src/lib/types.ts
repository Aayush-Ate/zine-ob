export type SidebarSection =
  | 'all-notes'
  | 'drawings'
  | 'folders'
  | 'shared'
  | 'archived'
  | 'settings'
  | 'support'
  | 'account'
  | 'plugins'
  | 'graph';

export type ThemeType = 'light' | 'dark' | 'catppuccin' | 'carbon' | 'vercel' | 'ghosty' | 'custom';

export interface ThemeConfig {
  type: ThemeType;
  fontSans: string;
  fontSerif: string;
  fontMono: string;
  colors: {
    bg: string;
    paper: string;
    ink: string;
    muted: string;
    accent: string;
    line: string;
  };
}

export interface Vault {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  icon?: string;
  isExternal?: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
}

export interface Note {
  id: string;
  vaultId: string;
  title: string;
  content: string;
  date: string;
  updatedAt?: string; // ISO string
  tags: string[];
  layoutType: 'editorial' | 'minimal';
  links: string[]; // IDs of other notes
  archived?: boolean;
  shared?: boolean;
  noteType?: 'note' | 'drawing';
  linkedNoteId?: string | null;
  cover?: string; // URL for cover photo
}

export interface ToolbarAction {
  name: string;
  action: (editor: any) => void;
  className?: string;
  title?: string;
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  author: string;
  downloads: string;
  active: boolean;
  category: 'Editor' | 'UI' | 'Sync' | 'Export' | 'Tech' | 'PDF' | 'AI' | 'Media';
  toolbarActions?: ToolbarAction[];
}

export type AIProvider = 'ollama' | 'gemini' | 'openrouter';

export interface AISettingsConfig {
  provider: AIProvider;
  geminiKey: string;
  openrouterKey: string;
  ollamaUrl: string;
}

export interface StorageSettings {
  mode: 'local' | 'icloud' | 'git' | 'manual';
  autoSync: boolean;
  backupInterval: 'off' | 'hourly' | 'daily';
  storagePath: string;
}

export interface NotificationSettings {
  enabled: boolean;
  sounds: boolean;
  permission: 'default' | 'granted' | 'denied' | 'unsupported';
}

export const INITIAL_PLUGINS: Plugin[] = [
  { 
    id: 'vim-mode', 
    name: 'Vim Mode', 
    description: 'Edit your notes with Vim keybindings for maximum efficiency.', 
    author: 'Aayush Ate', 
    downloads: '1.2M', 
    active: false,
    category: 'Editor'
  },
  { 
    id: 'mermaid-diagrams', 
    name: 'Mermaid Diagrams', 
    description: 'Render complex diagrams and flowcharts using Mermaid.js syntax.', 
    author: 'Mermaid Team', 
    downloads: '850K', 
    active: true,
    category: 'Editor'
  },
  { 
    id: 'mathjax', 
    name: 'MathJax', 
    description: 'Beautiful LaTeX math rendering for scientific and mathematical notes.', 
    author: 'MathJax Consortium', 
    downloads: '500K', 
    active: true,
    category: 'Editor'
  },
  { 
    id: 'modern-screenshot', 
    name: 'Modern Screenshot', 
    description: 'Export PDFs with perfect CSS rendering including OKLAB colors, gradients, and modern features.', 
    author: 'Modern Screenshot Team', 
    downloads: '250K', 
    active: true,
    category: 'PDF'
  },
  { 
    id: 'pdf-viewer', 
    name: 'PDF Plus', 
    description: 'Advanced PDF viewer and annotator for your research papers.', 
    author: 'PDF Team', 
    downloads: '1.1M', 
    active: true,
    category: 'PDF'
  },
  { 
    id: 'tech-stack-analyzer', 
    name: 'Tech Stack', 
    description: 'Analyze and visualize your technical stack across projects.', 
    author: 'DevTools', 
    downloads: '300K', 
    active: false,
    category: 'Tech'
  },
  { 
    id: 'git-sync', 
    name: 'Git Sync', 
    description: 'Sync your vaults with GitHub repositories automatically.', 
    author: 'Aayush Ate', 
    downloads: '250K', 
    active: false,
    category: 'Sync'
  },
  { 
    id: 'ai-autocomplete', 
    name: 'Smart AI', 
    description: 'Intelligent AI-powered autocomplete and content generation.', 
    author: 'AI Labs', 
    downloads: '2.5M', 
    active: true,
    category: 'AI'
  },
  { 
    id: 'dataview', 
    name: 'Dataview', 
    description: 'Complex data queries and visualization for your knowledge base.', 
    author: 'Blacksmith', 
    downloads: '4.2M', 
    active: true,
    category: 'Tech'
  },
  { 
    id: 'kanban', 
    name: 'Kanban Board', 
    description: 'Create and manage project boards directly in your notes.', 
    author: 'Mgmeyers', 
    downloads: '3.1M', 
    active: false,
    category: 'UI'
  },
  { 
    id: 'excalidraw', 
    name: 'Excalidraw', 
    description: 'Hand-drawn diagrams and sketching for visual thinking.', 
    author: 'Zsviczian', 
    downloads: '2.8M', 
    active: true,
    category: 'Editor'
  },
  {
    id: 'excalidraw-core',
    name: 'Excalidraw Core',
    description: 'Open-source Excalidraw whiteboard engine and scene format support.',
    author: 'Excalidraw',
    downloads: 'GitHub',
    active: false,
    category: 'Editor'
  },
  {
    id: 'excalidraw-libraries',
    name: 'Excalidraw Libraries',
    description: 'Community shape libraries and reusable diagram assets for canvas work.',
    author: 'Excalidraw Community',
    downloads: 'GitHub',
    active: false,
    category: 'Media'
  },
  {
    id: 'excalidraw-scripts',
    name: 'Excalidraw Scripts',
    description: 'Open-source automation scripts for diagram and sketch workflows.',
    author: 'Zsviczian',
    downloads: 'GitHub',
    active: false,
    category: 'Tech'
  },
  { 
    id: 'templater', 
    name: 'Templater', 
    description: 'Powerful template engine for automated note creation.', 
    author: 'SilentVoid', 
    downloads: '3.5M', 
    active: false,
    category: 'Editor'
  },
  { 
    id: 'calendar', 
    name: 'Calendar', 
    description: 'Visualize your notes in a daily and monthly calendar view.', 
    author: 'Liam Cain', 
    downloads: '1.9M', 
    active: true,
    category: 'UI'
  },
  { 
    id: 'pdf-pro', 
    name: 'PDF Pro', 
    description: 'Advanced PDF export with custom layouts and zine-style formatting.', 
    author: 'Aayush Ate', 
    downloads: '150K', 
    active: true,
    category: 'Export'
  },
  { 
    id: 'zotero-integration', 
    name: 'Zotero Integration', 
    description: 'Manage your citations and references seamlessly from Zotero.', 
    author: 'Zotero Team', 
    downloads: '100K', 
    active: false,
    category: 'Sync'
  },
  { 
    id: 'outliner', 
    name: 'Outliner', 
    description: 'Work with your lists like a pro. Indent, outdent, and move items with ease.', 
    author: 'Aayush Ate', 
    downloads: '200K', 
    active: true,
    category: 'Editor'
  },
  { 
    id: 'advanced-tables', 
    name: 'Advanced Tables', 
    description: 'Powerful markdown table editing and navigation.', 
    author: 'tgrosinger', 
    downloads: '2.1M', 
    active: false,
    category: 'Editor'
  },
  { 
    id: 'periodic-notes', 
    name: 'Periodic Notes', 
    description: 'Create and organize daily, weekly, and monthly notes.', 
    author: 'liamcain', 
    downloads: '1.2M', 
    active: false,
    category: 'Editor'
  },
  { 
    id: 'sliding-panes', 
    name: 'Sliding Panes', 
    description: 'Andy Matuschak-style pane navigation for connected thinking.', 
    author: 'deathau', 
    downloads: '950K', 
    active: false,
    category: 'UI'
  }
];
