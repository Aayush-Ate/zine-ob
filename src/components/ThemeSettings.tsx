import React, { useState } from 'react';
import { ThemeType, ThemeConfig } from '../lib/types';
import { Check, Palette, Type, Terminal, Monitor, Layout, Eye, Github, Link, Plus } from 'lucide-react';
import { motion } from 'motion/react';

interface ThemeSettingsProps {
  currentTheme: ThemeType;
  onThemeChange: (theme: ThemeType) => void;
  customConfig: ThemeConfig;
  onCustomConfigChange: (config: ThemeConfig) => void;
  onImportTheme?: (url: string) => Promise<boolean>;
}

const THEME_PRESETS: { id: ThemeType; name: string; icon: React.ReactNode; description: string }[] = [
  { id: 'light', name: 'Paper Light', icon: <Monitor size={16} />, description: 'Classic editorial feel with high legibility.' },
  { id: 'dark', name: 'Ink Dark', icon: <MoonIcon />, description: 'High contrast dark mode for focused writing.' },
  { id: 'catppuccin', name: 'Catppuccin', icon: <Palette size={16} />, description: 'Soothing pastel colors for a cozy workspace.' },
  { id: 'carbon', name: 'IBM Carbon', icon: <Layout size={16} />, description: 'Professional, grid-based design system.' },
  { id: 'vercel', name: 'Vercel', icon: <Terminal size={16} />, description: 'Minimalist, developer-focused aesthetic.' },
  { id: 'ghosty', name: 'Ghosty Terminal', icon: <Terminal size={16} />, description: 'Neon green terminal vibe with monospace focus.' },
  { id: 'custom', name: 'Custom Studio', icon: <Palette size={16} />, description: 'Your own typography and color palette.' },
];

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

const FONT_CATALOG = {
  sans: ['Inter', 'Space Grotesk', 'system-ui'],
  serif: ['Newsreader', 'Playfair Display', 'Cormorant Garamond'],
  mono: ['JetBrains Mono', 'ui-monospace', 'Courier New'],
};

export const ThemeSettings: React.FC<ThemeSettingsProps> = ({ 
  currentTheme, 
  onThemeChange, 
  customConfig, 
  onCustomConfigChange,
  onImportTheme,
}) => {
  const [importUrl, setImportUrl] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const handleImportTheme = async () => {
    if (!importUrl.trim() || !onImportTheme) return;
    setIsImporting(true);
    try {
      const ok = await onImportTheme(importUrl.trim());
      if (ok) setImportUrl('');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Theme Presets Grid */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted flex items-center gap-2">
            <Palette size={12} /> Theme Presets
          </h3>
          <div className="flex items-center gap-2 bg-bg/50 p-1.5 rounded-xl border border-line">
            <div className="relative">
              <Link size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input 
                type="text"
                placeholder="GitHub or Theme URL..."
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                className="bg-paper border border-line rounded-lg pl-8 pr-3 py-1.5 text-[10px] outline-none focus:border-accent w-56"
              />
            </div>
            <button 
              onClick={handleImportTheme}
              disabled={!onImportTheme || isImporting || !importUrl.trim()}
              className="px-4 py-1.5 bg-accent text-bg rounded-lg text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 shadow-sm hover:shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              <Plus size={12} /> {isImporting ? "Importing..." : "Import Theme"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onThemeChange(preset.id)}
              className={`flex items-start gap-4 p-4 rounded-2xl border transition-all text-left group ${
                currentTheme === preset.id 
                  ? 'bg-accent/5 border-accent shadow-sm' 
                  : 'bg-paper border-line hover:border-accent/50 hover:bg-bg'
              }`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                currentTheme === preset.id ? 'bg-accent text-bg' : 'bg-bg text-muted group-hover:text-accent'
              }`}>
                {preset.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-bold">{preset.name}</span>
                  {currentTheme === preset.id && <Check size={14} className="text-accent" />}
                </div>
                <p className="text-[10px] text-muted leading-relaxed line-clamp-2">{preset.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Custom Theme Configuration */}
      {currentTheme === 'custom' && (
        <motion.section 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6 pt-6 border-t border-line"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted flex items-center gap-2">
              <Type size={12} /> Typography Catalog
            </h3>
            <span className="text-[10px] font-mono text-accent bg-accent/10 px-2 py-0.5 rounded">LIVE_PREVIEW_ACTIVE</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Sans Font */}
            <div className="space-y-2">
              <label className="text-[9px] font-bold uppercase tracking-widest text-muted">Sans Serif</label>
              <select 
                value={customConfig.fontSans}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontSans: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs outline-none focus:border-accent"
              >
                {FONT_CATALOG.sans.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            {/* Serif Font */}
            <div className="space-y-2">
              <label className="text-[9px] font-bold uppercase tracking-widest text-muted">Serif (Display)</label>
              <select 
                value={customConfig.fontSerif}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontSerif: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs outline-none focus:border-accent"
              >
                {FONT_CATALOG.serif.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            {/* Mono Font */}
            <div className="space-y-2">
              <label className="text-[9px] font-bold uppercase tracking-widest text-muted">Monospace</label>
              <select 
                value={customConfig.fontMono}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontMono: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs outline-none focus:border-accent"
              >
                {FONT_CATALOG.mono.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted flex items-center gap-2">
              <Palette size={12} /> Color Palette
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Object.entries(customConfig.colors).map(([key, value]) => (
                <div key={key} className="space-y-1.5">
                  <label className="text-[9px] font-bold uppercase tracking-widest text-muted capitalize">{key}</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={value}
                      onChange={(e) => onCustomConfigChange({
                        ...customConfig,
                        colors: { ...customConfig.colors, [key]: e.target.value }
                      })}
                      className="w-8 h-8 rounded-lg border border-line cursor-pointer bg-transparent"
                    />
                    <input 
                      type="text"
                      value={value}
                      onChange={(e) => onCustomConfigChange({
                        ...customConfig,
                        colors: { ...customConfig.colors, [key]: e.target.value }
                      })}
                      className="flex-1 bg-bg border border-line rounded-lg px-2 py-1.5 text-[10px] font-mono outline-none focus:border-accent"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.section>
      )}

      {/* Live Preview Card */}
      <section className="pt-6 border-t border-line">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted mb-4 flex items-center gap-2">
          <Eye size={12} /> Dynamic Preview
        </h3>
        <div className="bg-bg rounded-2xl p-8 border border-line overflow-hidden relative group">
          <div className="absolute top-4 right-4 text-[8px] font-mono text-muted/40 uppercase tracking-widest">Preview_Buffer_01</div>
          <div className="max-w-md mx-auto space-y-4">
            <h4 className="text-2xl font-serif font-bold leading-tight">The quick brown fox jumps over the lazy dog.</h4>
            <p className="text-sm leading-relaxed opacity-80">
              Sphinx of black quartz, judge my vow. Grumpy wizards make toxic brew for the evil Queen and Jack.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button className="px-4 py-1.5 bg-accent text-bg rounded-lg text-[10px] font-bold uppercase tracking-widest">Primary Action</button>
              <button className="px-4 py-1.5 border border-line text-muted rounded-lg text-[10px] font-bold uppercase tracking-widest">Secondary</button>
            </div>
            <div className="pt-4 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-accent" />
              <div className="text-[10px] font-mono text-muted">System.log: Theme updated successfully.</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
