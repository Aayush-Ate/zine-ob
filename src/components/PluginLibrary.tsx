import React from 'react';

interface Plugin {
  id: string;
  name: string;
  description: string;
  icon: string;
}

const PLUGINS: Plugin[] = [
  { id: 'graph', name: 'Graph View', description: 'Visualize the connections between your notes in a technical grid.', icon: 'GV' },
  { id: 'backlinks', name: 'Backlinks', description: 'See which notes link to the current document.', icon: 'BL' },
  { id: 'markdown', name: 'Markdown Engine', description: 'Enhanced markdown rendering for zine layouts.', icon: 'M' },
  { id: 'charts', name: 'D3 Visualizer', description: 'Dynamic data visualization blocks.', icon: 'D3' },
  { id: 'typography', name: 'Editorial Fonts', description: 'Access to premium editorial font families.', icon: 'Aa' },
  { id: 'images', name: 'AI Image Gen', description: 'Generate zine-style imagery with Gemini.', icon: 'AI' },
  { id: 'archive', name: 'Archive Sync', description: 'Sync notes with the Dan Hollick Archive.', icon: 'AS' },
  { id: 'git', name: 'Git Sync', description: 'Version control for your vaults.', icon: 'Git' },
  { id: 'daily', name: 'Daily Notes', description: 'Quickly create notes for the current date.', icon: 'DN' },
];

export const PluginLibrary: React.FC = () => {
  return (
    <div className="flex flex-col h-full zine-sidebar border-l border-line">
      <div className="grid-cell">
        <span className="data-value">Plugin Library</span>
        <div className="font-serif italic text-2xl mt-2">Extensions</div>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {PLUGINS.map((plugin) => (
          <div key={plugin.id} className="grid-cell group cursor-pointer hover:bg-ink hover:text-bg transition-all">
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 border border-current flex items-center justify-center font-mono text-xs">
                {plugin.icon}
              </div>
              <span className="data-value opacity-40 group-hover:opacity-100">Active</span>
            </div>
            <h3 className="font-serif italic text-xl leading-tight">{plugin.name}</h3>
            <p className="font-mono text-[10px] mt-2 opacity-60 group-hover:opacity-100 leading-relaxed">
              {plugin.description}
            </p>
            <button className="mt-6 font-mono text-[9px] uppercase tracking-widest border border-current px-3 py-1 group-hover:bg-bg group-hover:text-ink">
              Configure
            </button>
          </div>
        ))}
      </div>
      <div className="grid-cell border-t border-line mt-auto">
        <span className="data-value">Library Status</span>
        <div className="font-mono text-[10px] mt-2 opacity-60">
          Plugins: {PLUGINS.length}<br />
          Updates Available: 2<br />
          System: Stable
        </div>
      </div>
    </div>
  );
};
