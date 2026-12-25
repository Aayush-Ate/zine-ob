import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Note } from '../lib/types';
import { noteFinder, wikiLinks } from '../lib/obsidian';

interface Node {
  id: string;
  title: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

interface Edge {
  source: string;
  target: string;
}

interface GraphViewProps {
  notes: Note[];
  onSelectNote: (id: string) => void;
  width?: number;
  height?: number;
}

const ACCENT_COLOR = 'var(--accent)';
const NODE_COLOR = 'var(--accent)';
const NODE_HOVER_COLOR = 'var(--accent-hover, var(--accent))';
const EDGE_COLOR = 'color-mix(in srgb, var(--accent) 32%, transparent)';
const EDGE_HOVER_COLOR = 'color-mix(in srgb, var(--accent) 85%, transparent)';
const TEXT_COLOR = 'var(--ink)';
const TEXT_MUTED = 'var(--muted)';

function buildEdgesFromNotes(notes: Note[]): Edge[] {
  const find = noteFinder(notes);
  const edges = new Map<string, Edge>();
  for (const note of notes) {
    for (const link of wikiLinks(note)) {
      const target = find(link, note.vaultId);
      if (!target || target.id === note.id) continue;
      edges.set([note.id, target.id].sort().join('\n'), { source: note.id, target: target.id });
    }
  }
  return [...edges.values()];
}

function createNodeFromNote(note: Note, index: number, total: number, width: number, height: number): Node {
  const centerX = width / 2;
  const centerY = height / 2;
  const angleStep = (2 * Math.PI) / Math.max(total, 1);
  const radius = Math.min(width, height) * 0.3;
  const angle = angleStep * index;

  return {
    id: note.id,
    title: note.title,
    x: centerX + Math.cos(angle) * radius + (Math.random() - 0.5) * 50,
    y: centerY + Math.sin(angle) * radius + (Math.random() - 0.5) * 50,
    vx: 0,
    vy: 0,
    radius: 6 + Math.min(wikiLinks(note).length * 1.5, 8),
  };
}

export const GraphView: React.FC<GraphViewProps> = ({ notes, onSelectNote, width, height }) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState({ width: width || 800, height: height || 600 });
  // Big vaults get a bigger world to spread out in, zoomed to fit the view.
  const world = Math.max(1, Math.sqrt(notes.length / 45));
  const [zoom, setZoom] = useState(1 / world);
  const pressedAt = useRef({ x: 0, y: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [showLabels, setShowLabels] = useState(true);
  const requestRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const edgesRef = useRef(edges);
  const dimensionsRef = useRef(dimensions);
  const dragNodeIdRef = useRef(dragNodeId);
  const mousePosRef = useRef({ x: -100, y: -100 });
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const nodesRef = useRef<Node[]>([]);
  const indexByIdRef = useRef<Map<string, number>>(new Map());
  const settledRef = useRef(0);

  edgesRef.current = edges;
  dimensionsRef.current = { width: dimensions.width * world, height: dimensions.height * world };
  dragNodeIdRef.current = dragNodeId;
  if (dragNodeId) settledRef.current = 0;
  panRef.current = pan;
  zoomRef.current = zoom;

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const nextPos = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
        mousePosRef.current = nextPos;
      }
    };
    const handleMouseUp = () => setDragNodeId(null);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  useEffect(() => {
    if (width || height) return;
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const { width: w, height: h } = entries[0].contentRect;
      if (w > 0 && h > 0) {
        setDimensions({ width: w, height: h });
        settledRef.current = 0;
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height]);

  // Prop-driven resize must also wake the settled sim
  useEffect(() => {
    settledRef.current = 0;
    if (width && height) setDimensions({ width, height });
  }, [width, height]);

  // Keep mutable sim copy in sync when notes change (single copy, no per-frame alloc)
  useEffect(() => {
    setEdges(buildEdgesFromNotes(notes));
    settledRef.current = 0;

    setNodes((prevNodes) => {
      const prevById = new Map(prevNodes.map((node) => [node.id, node]));

      const next = notes.map((note, index) => {
        const existing = prevById.get(note.id);
        if (existing) {
          return {
            ...existing,
            title: note.title,
            radius: 6 + Math.min(wikiLinks(note).length * 1.5, 8),
          };
        }

        return createNodeFromNote(
          note,
          index,
          notes.length,
          dimensionsRef.current.width,
          dimensionsRef.current.height,
        );
      });
      nodesRef.current = next.map((n) => ({ ...n }));
      indexByIdRef.current = new Map(nodesRef.current.map((n, i) => [n.id, i] as [string, number]));
      return next;
    });
  }, [notes]);

  useEffect(() => {
    let frameCount = 0;
    // Same visuals: repulsion 800, attraction 0.05, friction 0.90,
    // centerGravity 0.008, idealEdgeLength 120, cutoff 300.
    const animate = () => {
      frameCount++;
      if (frameCount % 2 === 0) {
        requestRef.current = requestAnimationFrame(animate);
        return;
      }

      const sim = nodesRef.current;
      if (sim.length === 0) {
        requestRef.current = requestAnimationFrame(animate);
        return;
      }
      const activeDragId = dragNodeIdRef.current;
      if (!activeDragId && settledRef.current > 90) {
        requestRef.current = requestAnimationFrame(animate);
        return;
      }

      const currentEdges = edgesRef.current;
      const { width: graphWidth, height: graphHeight } = dimensionsRef.current;
      const activeMousePos = mousePosRef.current;
      const activePan = panRef.current;
      const activeZoom = zoomRef.current;

      const repulsion = 800;
      const attraction = 0.05;
      const friction = 0.90;
      const centerGravity = 0.008;
      const idealEdgeLength = 120;
      const cutoff2 = 300 * 300;

      const indexById = indexByIdRef.current;

      for (let i = 0; i < sim.length; i++) {
        const ni = sim[i];
        for (let j = i + 1; j < sim.length; j++) {
          const nj = sim[j];
          const dx = ni.x - nj.x;
          const dy = ni.y - nj.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > cutoff2 || d2 < 1e-6) continue;
          const dist = Math.sqrt(d2);
          const force = repulsion / d2;
          const fx = (dx / dist) * force * 20;
          const fy = (dy / dist) * force * 20;
          ni.vx += fx;
          ni.vy += fy;
          nj.vx -= fx;
          nj.vy -= fy;
        }
      }

      for (let k = 0; k < currentEdges.length; k++) {
        const edge = currentEdges[k];
        const si = indexById.get(edge.source);
        const ti = indexById.get(edge.target);
        if (si === undefined || ti === undefined) continue;
        const source = sim[si];
        const target = sim[ti];
        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) continue;
        const dist = Math.sqrt(d2);
        const force = (dist - idealEdgeLength) * attraction;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        source.vx += fx;
        source.vy += fy;
        target.vx -= fx;
        target.vy -= fy;
      }

      let maxV2 = 0;
      for (let i = 0; i < sim.length; i++) {
        const node = sim[i];
        node.vx += (graphWidth / 2 - node.x) * centerGravity;
        node.vy += (graphHeight / 2 - node.y) * centerGravity;

        if (activeDragId === node.id) {
          node.x = (activeMousePos.x - activePan.x) / activeZoom;
          node.y = (activeMousePos.y - activePan.y) / activeZoom;
          node.vx = 0;
          node.vy = 0;
          continue;
        }
        node.vx *= friction;
        node.vy *= friction;
        // Crowded nodes repel hard at first: cap the speed so none fly off.
        const speed = Math.hypot(node.vx, node.vy);
        if (speed > 24) {
          node.vx *= 24 / speed;
          node.vy *= 24 / speed;
        }
        node.x = Math.min(graphWidth - 20, Math.max(20, node.x + node.vx));
        node.y = Math.min(graphHeight - 20, Math.max(20, node.y + node.vy));
        const v2 = node.vx * node.vx + node.vy * node.vy;
        if (v2 > maxV2) maxV2 = v2;

        const margin = 50;
        if (node.x < margin) node.vx += (margin - node.x) * 0.01;
        if (node.x > graphWidth - margin) node.vx -= (node.x - (graphWidth - margin)) * 0.01;
        if (node.y < margin) node.vy += (margin - node.y) * 0.01;
        if (node.y > graphHeight - margin) node.vy -= (node.y - (graphHeight - margin)) * 0.01;
      }

      if (maxV2 < 0.0004 && !activeDragId) settledRef.current++;
      else settledRef.current = 0;

      // Sync to React at 30fps; skip copy when settled (no visual change)
      if (settledRef.current <= 90 || activeDragId) {
        setNodes(sim.map((n) => ({ ...n })));
      }

      requestRef.current = requestAnimationFrame(animate);
    };

    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  const displayWidth = width || dimensions.width;
  const displayHeight = height || dimensions.height;
  const nodeById = React.useMemo(() => new Map(nodes.map((n) => [n.id, n] as [string, Node])), [nodes]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Zoom around the pointer.
      const rect = el.getBoundingClientRect();
      const from = zoomRef.current;
      const to = Math.max(0.1, Math.min(3, from * Math.exp(-e.deltaY * 0.004)));
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const { x: panX, y: panY } = panRef.current;
      setZoom(to);
      setPan({ x: x - ((x - panX) * to) / from, y: y - ((y - panY) * to) / from });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Handle pan start on background (not on nodes)
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as Element).closest('[data-graph-node]')) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  }, [pan]);

  // Handle pan move
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isPanning) {
        setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
      }
    };
    const handleMouseUp = () => {
      setIsPanning(false);
      setDragNodeId(null);
    };
    
    if (isPanning || dragNodeId) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isPanning, panStart, dragNodeId]);

  // Reset view
  const resetView = () => {
    setZoom(1 / world);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div 
      ref={containerRef} 
      className="relative w-full h-full overflow-hidden bg-paper rounded-2xl"
      onMouseDown={handleMouseDown}
      style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
    >
      {/* Controls */}
      <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1 bg-paper rounded-lg p-1 border border-line">
          <button
            onClick={() => setZoom(z => Math.max(0.1, z * 0.9))}
            className="p-1.5 hover:bg-line/50 rounded text-ink transition-colors"
            title="Zoom out"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </button>
          <span className="text-xs text-muted px-1 min-w-[3rem] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom(z => Math.min(3, z * 1.1))}
            className="p-1.5 hover:bg-line/50 rounded text-ink transition-colors"
            title="Zoom in"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </button>
        </div>
        
        <button
          onClick={resetView}
          className="p-1.5 bg-paper hover:bg-line/50 rounded-lg text-ink transition-colors border border-line"
          title="Reset view"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 12" />
            <path d="M3 3v9h9" />
          </svg>
        </button>
        
        <button
          onClick={() => setShowLabels(!showLabels)}
          className={`p-1.5 rounded-lg transition-colors border border-line ${showLabels ? 'bg-accent text-white' : 'bg-paper text-ink hover:bg-line/50'}`}
          title="Toggle labels"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 7V4h20v3" />
            <path d="M9 20h6" />
            <path d="M12 4v16" />
          </svg>
        </button>
      </div>

      {/* Stats */}
      <div className="absolute bottom-4 left-4 z-10 bg-paper rounded-lg px-3 py-2 border border-line">
        <p className="text-xs text-muted">
          {nodes.length} nodes · {edges.length} links
        </p>
      </div>

      <svg 
        width={displayWidth} 
        height={displayHeight} 
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ cursor: dragNodeId ? 'grabbing' : isPanning ? 'grabbing' : 'grab' }}
      >
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`} className="pointer-events-auto">
          {/* Edges */}
          <g>
            {edges.map((edge) => {
              const source = nodeById.get(edge.source);
              const target = nodeById.get(edge.target);
              if (!source || !target) return null;
              
              const isConnectedToHover = hoverNodeId && (source.id === hoverNodeId || target.id === hoverNodeId);

              return (
                <line
                  key={`${edge.source}-${edge.target}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={isConnectedToHover ? EDGE_HOVER_COLOR : EDGE_COLOR}
                  strokeWidth={(isConnectedToHover ? 2 : 1) / Math.min(1, zoom)}
                />
              );
            })}
          </g>

          {/* Nodes */}
          <g>
            {nodes.map(node => {
              const isHovered = hoverNodeId === node.id;
              const hasLinks = node.radius > 6;
              
              return (
                <g 
                  key={node.id}
                  data-graph-node
                  transform={`translate(${node.x},${node.y})`}
                  onMouseEnter={() => setHoverNodeId(node.id)}
                  onMouseLeave={() => setHoverNodeId(null)}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    pressedAt.current = { x: e.clientX, y: e.clientY };
                    setDragNodeId(node.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    // The end of a drag is not a click.
                    if (Math.hypot(e.clientX - pressedAt.current.x, e.clientY - pressedAt.current.y) < 5) onSelectNote(node.id);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Glow effect for nodes with links */}
                  {hasLinks && (
                    <circle
                      r={node.radius + 4}
                      fill={ACCENT_COLOR}
                      opacity={isHovered ? 0.3 : 0.1}
                      className="transition-all duration-300"
                    />
                  )}
                  
                  {/* Main node circle */}
                  <circle
                    r={node.radius}
                    fill={isHovered ? NODE_HOVER_COLOR : hasLinks ? NODE_COLOR : 'var(--muted)'}
                    stroke={isHovered ? 'var(--paper)' : 'transparent'}
                    strokeWidth={2}
                    className="transition-all duration-200"
                  />
                  
                  {/* Label */}
                  {showLabels && (isHovered || zoom > 0.75) && (
                    <text
                      y={node.radius + 12 / Math.min(1, zoom)}
                      textAnchor="middle"
                      fill={isHovered ? TEXT_COLOR : TEXT_MUTED}
                      fontSize={11 / Math.min(1, zoom)}
                      fontWeight={isHovered ? 600 : 400}
                      className="pointer-events-none select-none transition-all duration-200"
                      style={{ 
                        maxWidth: '100px',
                        overflow: 'hidden'
                      }}
                    >
                      {node.title.length > 28 ? `${node.title.slice(0, 27)}…` : node.title}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
    </div>
  );
};
