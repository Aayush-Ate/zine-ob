import React, { useState } from 'react';
import { ThemeType, ThemeConfig } from '../lib/types';
import { Check, Palette, Type, Terminal, Monitor, Layout, Eye, Link, Plus } from 'lucide-react';
import { motion } from 'motion/react';

interface ThemeSettingsProps {
  currentTheme: ThemeType;
  onThemeChange: (theme: ThemeType) => void;
  customConfig: ThemeConfig;
  onCustomConfigChange: (config: ThemeConfig) => void;
  onImportTheme?: (url: string) => Promise<boolean>;
  /** Empty means the theme's own accent. */
  accent: string;
  onAccentChange: (colour: string) => void;
}

const THEME_PRESETS: { id: ThemeType; name: string; icon: React.ReactNode; description: string }[] = [
  { id: 'light', name: 'Paper Light', icon: <Monitor size={16} />, description: 'Clean paper, indigo ink.' },
  { id: 'freehand', name: 'FreeHand Notebook', icon: <Type size={16} />, description: 'Squared paper, red ink.' },
  { id: 'dark', name: 'Ink Dark', icon: <MoonIcon />, description: 'Focused night writing.' },
  { id: 'catppuccin', name: 'Catppuccin', icon: <Palette size={16} />, description: 'Pastel, low glare.' },
  { id: 'carbon', name: 'IBM Carbon', icon: <Layout size={16} />, description: 'Structured grid.' },
  { id: 'vercel', name: 'Vercel', icon: <Terminal size={16} />, description: 'Monochrome developer.' },
  { id: 'ghosty', name: 'Ghosty Terminal', icon: <Terminal size={16} />, description: 'Green phosphor.' },
  { id: 'custom', name: 'Custom Studio', icon: <Palette size={16} />, description: 'Your type and colours.' },
];

/** Traditional Japanese colours from Sanzo Wada's combinations. */
const ACCENTS = [
  { name: 'Kurenai crimson', value: '#9a2a2a' },
  { name: 'Kaki persimmon', value: '#b4501f' },
  { name: 'Moegi green', value: '#4f7033' },
  { name: 'Asagi blue', value: '#2f6b84' },
  { name: 'Ai indigo', value: '#2b4c7e' },
  { name: 'Edo purple', value: '#5e4a8c' },
];

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

// Bundled with the app or part of macOS, so a theme looks the same offline.
const FONT_CATALOG = {
  sans: ['Inter', 'system-ui', 'Avenir Next'],
  serif: ['Newsreader', 'Charter', 'Georgia', 'Palatino'],
  mono: ['JetBrains Mono', 'ui-monospace', 'Menlo'],
};

export const ThemeSettings: React.FC<ThemeSettingsProps> = ({ 
  currentTheme, 
  onThemeChange, 
  customConfig, 
  onCustomConfigChange,
  onImportTheme,
  accent,
  onAccentChange,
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
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-medium flex items-center gap-2">
            <Palette size={14} /> Theme presets
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Link size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                aria-label="Theme URL"
                placeholder="GitHub or theme URL"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                className="bg-paper border border-line rounded-lg pl-8 pr-3 py-2 text-xs focus:border-accent w-56"
              />
            </div>
            <button
              onClick={handleImportTheme}
              disabled={!onImportTheme || isImporting || !importUrl.trim()}
              className="primary-button px-3 py-2 text-xs disabled:opacity-50"
            >
              <Plus size={12} /> {isImporting ? "Importing…" : "Import"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onThemeChange(preset.id)}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-all text-left group ${
                currentTheme === preset.id
                  ? 'bg-accent/5 border-accent'
                  : 'bg-paper border-line hover:border-accent/50 hover:bg-bg'
              }`}
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                currentTheme === preset.id ? 'bg-accent text-white' : 'bg-bg text-muted group-hover:text-accent'
              }`}>
                {preset.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-bold">{preset.name}</span>
                  {currentTheme === preset.id && <Check size={14} className="text-accent" />}
                </div>
                <p className="text-xs text-muted leading-relaxed">{preset.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {currentTheme !== 'custom' && (
        <section>
          <h3 className="text-sm font-medium flex items-center gap-2 mb-3">
            <Palette size={14} /> Accent colour
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENTS.map((item) => (
              <button
                key={item.value}
                type="button"
                title={item.name}
                aria-label={item.name}
                aria-pressed={accent === item.value}
                onClick={() => onAccentChange(item.value)}
                style={{ backgroundColor: item.value }}
                className="grid h-8 w-8 place-items-center rounded-full text-white"
              >
                {accent === item.value && <Check size={14} />}
              </button>
            ))}
            <input
              type="color"
              aria-label="Any accent colour"
              title="Any colour"
              value={accent || '#4f46e5'}
              onChange={(e) => onAccentChange(e.target.value)}
              className="h-8 w-12 cursor-pointer rounded-lg border border-line bg-paper p-1"
            />
            <button type="button" disabled={!accent} onClick={() => onAccentChange('')} className="min-h-[32px] px-3 text-xs text-muted hover:text-ink disabled:opacity-40">
              Theme default
            </button>
          </div>
        </section>
      )}

      {/* Custom Theme Configuration */}
      {currentTheme === 'custom' && (
        <motion.section 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6 pt-6 border-t border-line"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium flex items-center gap-2">
              <Type size={14} /> Typography
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Sans Font */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-muted">Sans Serif</label>
              <select 
                value={customConfig.fontSans}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontSans: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs focus:border-accent"
              >
                {FONT_CATALOG.sans.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            {/* Serif Font */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-muted">Serif (Display)</label>
              <select 
                value={customConfig.fontSerif}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontSerif: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs focus:border-accent"
              >
                {FONT_CATALOG.serif.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            {/* Mono Font */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-muted">Monospace</label>
              <select 
                value={customConfig.fontMono}
                onChange={(e) => onCustomConfigChange({ ...customConfig, fontMono: e.target.value })}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-xs focus:border-accent"
              >
                {FONT_CATALOG.mono.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-medium text-muted flex items-center gap-2">
              <Palette size={12} /> Color Palette
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Object.entries(customConfig.colors).map(([key, value]) => (
                <div key={key} className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted capitalize">{key}</label>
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
                      className="flex-1 bg-bg border border-line rounded-lg px-2 py-1.5 text-[10px] font-mono focus:border-accent"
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
        <h3 className="text-sm font-medium mb-4 flex items-center gap-2">
          <Eye size={14} /> Preview
        </h3>
        <div className="bg-bg rounded-xl p-6 border border-line">
          <div className="max-w-md space-y-3">
            <h4 className="text-2xl font-serif font-bold leading-tight">A note worth returning to</h4>
            <p className="text-sm leading-relaxed text-muted">
              Keep the important idea clear, add useful context, and let the rest stay quiet.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button className="primary-button text-xs">Primary action</button>
              <button className="px-4 py-2 border border-line text-muted rounded-lg text-xs font-medium">Secondary</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
