import React, { useMemo } from "react";
import { motion } from "motion/react";
import { Network } from "lucide-react";
import type { Note } from "../lib/types";

interface KnowledgeGraphProps {
  notes: Note[];
  onSelectNote: (id: string) => void;
  title?: string;
  subtitle?: string;
}

type GraphNode = {
  id: string;
  note: Note;
  x: number;
  y: number;
  degree: number;
};

type GraphEdge = {
  from: string;
  to: string;
  weight: number;
  kind: "link" | "tag" | "sequence";
};

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function extractWikiLinks(content: string) {
  return Array.from(content.matchAll(/\[\[([^[\]|#]+)(?:\|[^\]]+)?\]\]/g))
    .map((match) => match[1]?.trim())
    .filter((value): value is string => Boolean(value));
}

function buildGraph(notes: Note[]) {
  const candidates = [...notes]
    .filter((note) => !note.archived)
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.date).getTime() -
        new Date(a.updatedAt || a.date).getTime(),
    )
    .slice(0, 18);

  const titleToId = new Map(
    candidates.map((note) => [normalize(note.title), note.id]),
  );
  const edgeMap = new Map<string, GraphEdge>();

  const addEdge = (
    from: string,
    to: string,
    kind: GraphEdge["kind"],
    weight: number,
  ) => {
    if (!from || !to || from === to) return;
    const [a, b] = [from, to].sort();
    const key = `${a}:${b}`;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.weight = Math.max(existing.weight, weight);
      if (existing.kind !== "link" && kind === "link") {
        existing.kind = kind;
      }
      return;
    }
    edgeMap.set(key, { from: a, to: b, weight, kind });
  };

  candidates.forEach((note, index) => {
    const linkedIds = new Set<string>();

    (note.links ?? []).forEach((rawLink) => {
      const byId = candidates.find((candidate) => candidate.id === rawLink)?.id;
      const byTitle = titleToId.get(normalize(rawLink));
      if (byId) linkedIds.add(byId);
      if (byTitle) linkedIds.add(byTitle);
    });

    extractWikiLinks(note.content).forEach((title) => {
      const targetId = titleToId.get(normalize(title));
      if (targetId) linkedIds.add(targetId);
    });

    linkedIds.forEach((targetId) => addEdge(note.id, targetId, "link", 3));

    if (index > 0) {
      addEdge(note.id, candidates[index - 1].id, "sequence", 1);
    }
  });

  for (let index = 0; index < candidates.length; index += 1) {
    for (let inner = index + 1; inner < candidates.length; inner += 1) {
      const left = candidates[index];
      const right = candidates[inner];
      const sharedTags = left.tags.filter((tag) => right.tags.includes(tag));
      if (sharedTags.length > 0) {
        addEdge(left.id, right.id, "tag", Math.min(2, sharedTags.length));
      }
    }
  }

  const edges = Array.from(edgeMap.values());
  const degreeMap = new Map<string, number>();
  edges.forEach((edge) => {
    degreeMap.set(edge.from, (degreeMap.get(edge.from) || 0) + edge.weight);
    degreeMap.set(edge.to, (degreeMap.get(edge.to) || 0) + edge.weight);
  });

  const nodesByDegree = [...candidates].sort(
    (a, b) => (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0),
  );

  const rings = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4];
  const ringRadii = [0, 16, 26, 36, 44];
  const ringCounts = new Map<number, number>();

  const nodes: GraphNode[] = nodesByDegree.map((note, index) => {
    const ring = rings[index] ?? 4;
    const ringIndex = ringCounts.get(ring) || 0;
    ringCounts.set(ring, ringIndex + 1);
    const nodesInRing = rings.filter((value) => value === ring).length || 1;
    const angle =
      ring === 0 ? 0 : (Math.PI * 2 * ringIndex) / nodesInRing - Math.PI / 2;
    const radius = ringRadii[ring] || 44;
    const x = ring === 0 ? 50 : 50 + Math.cos(angle) * radius;
    const y = ring === 0 ? 50 : 50 + Math.sin(angle) * (radius * 0.72);
    return {
      id: note.id,
      note,
      x,
      y,
      degree: degreeMap.get(note.id) || 1,
    };
  });

  return { nodes, edges };
}

export const KnowledgeGraph: React.FC<KnowledgeGraphProps> = ({
  notes,
  onSelectNote,
  title = "Graph View Links",
  subtitle = "Brain-style map of note links, shared tags, and note proximity.",
}) => {
  const graph = useMemo(() => buildGraph(notes), [notes]);
  const nodeMap = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );

  if (graph.nodes.length === 0) {
    return (
      <section className="bg-paper rounded-3xl border border-line p-8">
        <div className="flex items-center gap-3 mb-3">
          <Network size={20} className="text-accent" />
          <h2 className="text-2xl font-serif font-bold">{title}</h2>
        </div>
        <p className="text-muted">
          Add a few notes to this vault and the graph will draw their
          relationships here.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-paper rounded-3xl border border-line p-6">
      <div className="flex items-center gap-3 mb-2">
        <Network size={20} className="text-accent" />
        <h2 className="text-2xl font-serif font-bold">{title}</h2>
      </div>
      <p className="text-sm text-muted mb-5">{subtitle}</p>

      <div className="relative rounded-[28px] border border-line overflow-hidden bg-paper">
        <svg
          viewBox="0 0 100 72"
          className="w-full h-[420px]"
          role="img"
          aria-label="Knowledge graph"
        >
          <defs>
            <linearGradient id="graph-edge" x1="0%" x2="100%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--accent) 15%, transparent)" />
              <stop offset="100%" stopColor="color-mix(in srgb, var(--accent) 50%, transparent)" />
            </linearGradient>
            <filter id="graph-glow">
              <feGaussianBlur stdDeviation="0.7" result="blurred" />
              <feMerge>
                <feMergeNode in="blurred" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {graph.edges.map((edge) => {
            const from = nodeMap.get(edge.from);
            const to = nodeMap.get(edge.to);
            if (!from || !to) return null;
            return (
              <line
                key={`${edge.from}-${edge.to}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="url(#graph-edge)"
                strokeWidth={edge.kind === "link" ? 0.6 : 0.3}
                opacity={edge.kind === "sequence" ? 0.35 : 0.75}
              />
            );
          })}

          {graph.nodes.map((node) => {
            const radius = Math.min(4.6, 2.4 + node.degree * 0.18);
            const label =
              node.note.title.length > 16
                ? `${node.note.title.slice(0, 16)}...`
                : node.note.title;
            return (
              <g
                key={node.id}
                onClick={() => onSelectNote(node.id)}
                style={{ cursor: "pointer" }}
              >
                <motion.circle
                  cx={node.x}
                  cy={node.y}
                  r={radius + 1.2}
                  fill="color-mix(in srgb, var(--accent) 12%, transparent)"
                  filter="url(#graph-glow)"
                  animate={{ opacity: [0.5, 0.9, 0.5] }}
                  transition={{
                    duration: 3.2,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: node.degree * 0.08,
                  }}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius}
                  fill="color-mix(in srgb, var(--accent) 92%, transparent)"
                  stroke="white"
                  strokeWidth={0.35}
                />
                <text
                  x={node.x}
                  y={node.y + radius + 3.4}
                  textAnchor="middle"
                  className="fill-ink text-[2.4px] font-semibold graph-mono"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
          <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-paper/90 border border-line text-muted">
            {graph.nodes.length} Nodes
          </span>
          <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-paper/90 border border-line text-muted">
            {graph.edges.length} Connections
          </span>
        </div>
      </div>
    </section>
  );
};
