import React, { useMemo } from 'react';

import { motion, useReducedMotion, useScroll, useTransform, MotionValue } from 'motion/react';

import { Note } from '../lib/types';

interface ParallaxBackgroundProps {
  note: Note;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

interface ShapeProps {
  id: number;
  type: number;
  x: number;
  y: number;
  size: number;
  speed: number;
  opacity: number;
  reduceMotion: boolean;
  scrollYProgress: MotionValue<number>;
}

const ParallaxShape: React.FC<ShapeProps> = React.memo(({ type, x, y, size, speed, opacity, reduceMotion, scrollYProgress }) => {
  const yOffset = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -1200 * speed]);
  const rotate = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : 180 * speed]);

  return (
    <motion.div
      style={{
        top: `${y}%`,
        left: `${x}%`,
        y: yOffset,
        rotate: rotate,
        opacity: opacity,
        willChange: 'transform',
      }}
      className="absolute"
    >
      <svg width={size} height={size} viewBox="0 0 100 100" className="text-ink">
        {/* Technical crosshair detail */}
        <line x1="45" y1="50" x2="55" y2="50" stroke="currentColor" strokeWidth="0.2" />
        <line x1="50" y1="45" x2="50" y2="55" stroke="currentColor" strokeWidth="0.2" />

        {type === 0 && (
          <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 4" />
        )}

        {type === 1 && (
          <>
            <rect x="10" y="10" width="80" height="80" fill="none" stroke="currentColor" strokeWidth="0.5" />
            <rect x="20" y="20" width="10" height="10" fill="currentColor" opacity="0.1" />
            <circle cx="80" cy="20" r="2" fill="currentColor" />
          </>
        )}

        {type === 2 && (
          <g>
            <path d="M10 90 L50 10 L90 90 Z" fill="none" stroke="currentColor" strokeWidth="0.5" />
            <circle cx="50" cy="45" r="5" fill="none" stroke="currentColor" strokeWidth="0.5" />
          </g>
        )}

        {type === 3 && (
          <g>
            <circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" strokeWidth="0.5" />
            <path d="M20 50 L80 50 M50 20 L50 80" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" />
            <rect x="45" y="45" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="0.5" />
          </g>
        )}

        {type === 4 && (
          <g>
            <rect x="25" y="25" width="50" height="50" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1 1" />
            <path d="M25 25 L75 75 M75 25 L25 75" stroke="currentColor" strokeWidth="0.2" opacity="0.5" />
          </g>
        )}
      </svg>
    </motion.div>
  );
});

const DiagramLine: React.FC<{
  x: number;
  y: number;
  length: number;
  angle: number;
  reduceMotion: boolean;
  scrollYProgress: MotionValue<number>;
}> = React.memo(({ x, y, length, angle, reduceMotion, scrollYProgress }) => {
  const draw = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [0, 1]);
  const yOffset = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -200]);

  return (
    <motion.div
      style={{
        top: `${y}%`,
        left: `${x}%`,
        rotate: angle,
        y: yOffset,
        width: length,
        opacity: 0.1,
      }}
      className="absolute h-px bg-ink origin-left"
    >
      <motion.div style={{ scaleX: draw }} className="w-full h-full bg-accent origin-left" />
      <div className="absolute -right-1 -top-1 w-2 h-2 rounded-full border border-ink" />
    </motion.div>
  );
});

function readingMinutes(content: string) {
  return Math.max(1, Math.ceil(content.split(/\s+/).filter(Boolean).length / 200));
}

export const ParallaxBackground: React.FC<ParallaxBackgroundProps> = ({ note, containerRef }) => {
  const { scrollYProgress } = useScroll({
    container: containerRef,
    offset: ['start start', 'end end'],
  });

  const reduceMotion = useReducedMotion() ?? false;

  // Hoisted transforms (Rules-of-Hooks fix + single MotionValue each).
  const labelY1 = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -200]);
  const labelY2 = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -400]);
  const progressTop = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);
  const progressText = useTransform(scrollYProgress, (v) => `${Math.round(v * 100)}%`);

  const shapes = useMemo(() => {
    const seed = note.title.length + note.content.length;
    const tagCount = Math.min(note.tags.length, 4);
    // Enough to give the page depth, few enough to stay behind the text.
    const numShapes = Math.min(7 + tagCount, 11);

    return Array.from({ length: numShapes }).map((_, i) => {
      const type = (seed + i) % 5;
      const x = (seed * (i + 13)) % 100;
      const y = (seed * (i + 27)) % 100;
      const size = 60 + ((seed + i) % 180);
      const speed = 0.05 + ((seed + i) % 8) * 0.08;
      const opacity = 0.05 + ((seed + i) % 4) * 0.012;

      return { id: i, type, x, y, size, speed, opacity };
    });
  }, [note.title.length, note.content.length, note.tags.length]);

  const lines = useMemo(() => {
    const seed = note.title.length;
    return Array.from({ length: 4 }).map((_, i) => ({
      id: i,
      x: (seed * (i + 7)) % 80 + 10,
      y: (seed * (i + 19)) % 80 + 10,
      length: 100 + (seed % 200),
      angle: (seed * (i + 3)) % 360,
    }));
  }, [note.title.length]);

  const tags = note.tags.filter((tag) => tag !== 'Draft');

  return (
    <div className="zine-backdrop absolute inset-0 overflow-hidden pointer-events-none z-0 text-ink">
      {/* Grid Pattern - Static */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-[size:80px_80px] opacity-[0.06]" />

      {/* Diagram Lines */}
      {lines.map((line) => (
        <DiagramLine key={line.id} {...line} reduceMotion={reduceMotion} scrollYProgress={scrollYProgress} />
      ))}

      {/* Dynamic Content-Driven Shapes */}
      {shapes.map((shape) => (
        <ParallaxShape key={shape.id} {...shape} reduceMotion={reduceMotion} scrollYProgress={scrollYProgress} />
      ))}

      {/* Technical Vertical Lines that respond to scroll */}
      <motion.div
        style={{ scaleY: reduceMotion ? 1 : scrollYProgress, opacity: 0.1 }}
        className="absolute left-[10%] top-0 w-px h-full bg-ink origin-top"
      />
      <motion.div
        style={{ scaleY: reduceMotion ? 1 : scrollYProgress, opacity: 0.1 }}
        className="absolute right-[10%] top-0 w-px h-full bg-ink origin-bottom"
      />

      {/* Margin labels carry the note's own data instead of invented coordinates */}
      <motion.div
        style={{ y: labelY1 }}
        className="absolute top-20 left-10 text-[8px] font-mono opacity-25 uppercase tracking-tighter"
      >
        {note.layoutType} // {readingMinutes(note.content)} min // {note.content.length} chars
      </motion.div>
      <motion.div
        style={{ y: labelY2 }}
        className="absolute bottom-40 right-10 text-[8px] font-mono opacity-25 uppercase tracking-tighter"
      >
        {tags.length > 0 ? tags.slice(0, 2).map((tag) => `#${tag}`).join(' ') : 'UNTAGGED'} //{' '}
        {note.id.substring(0, 10)}
      </motion.div>

      {/* Scroll Progress Indicator (Technical) */}
      <div className="absolute top-1/2 right-4 -translate-y-1/2 flex flex-col items-center gap-4 opacity-20">
        <div className="text-[8px] font-mono vertical-text uppercase tracking-widest">Scroll_Pos</div>
        <div className="w-px h-32 bg-ink/20 relative">
          <motion.div
            style={{ top: progressTop }}
            className="absolute left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-accent"
          />
        </div>
        <motion.div className="text-[8px] font-mono">{progressText}</motion.div>
      </div>
    </div>
  );
};
