import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

import { Note } from '../lib/types';

interface ParallaxBackgroundProps {
  note: Note;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const lines = (angle: number, gap: number): React.CSSProperties => ({
  backgroundImage: `linear-gradient(${angle}deg, currentColor 1px, transparent 1px)`,
  backgroundSize: `${gap}px ${gap}px`,
});

const grid: React.CSSProperties = {
  backgroundImage: `${lines(90, 80).backgroundImage}, ${lines(180, 80).backgroundImage}`,
  backgroundSize: '80px 80px',
};

/** One quiet paper texture per theme. No shapes over the reading column. */
const BACKDROPS: Record<string, React.CSSProperties> = {
  light: grid,
  dark: { backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.5px)', backgroundSize: '46px 46px' },
  freehand: lines(180, 4),
  catppuccin: { backgroundImage: 'radial-gradient(currentColor 1px, transparent 1.5px)', backgroundSize: '64px 64px' },
  carbon: lines(90, 64),
  vercel: grid,
  ghosty: lines(180, 4),
};

const themeName = () =>
  Object.keys(BACKDROPS).find((name) => document.documentElement.classList.contains(name)) ?? 'light';

function useThemeName() {
  const [name, setName] = useState(themeName);
  useEffect(() => {
    const observer = new MutationObserver(() => setName(themeName()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return name;
}

/** The right-hand rail is a real outline: headings are clickable and show where you are. */
export const ParallaxBackground: React.FC<ParallaxBackgroundProps> = ({ note, containerRef }) => {
  const { scrollYProgress } = useScroll({ container: containerRef, offset: ['start start', 'end end'] });
  const reduceMotion = useReducedMotion() ?? false;
  const backdrop = BACKDROPS[useThemeName()];
  const backdropY = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -160]);
  const progressTop = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);
  const progressText = useTransform(scrollYProgress, (value) => `${Math.round(value * 100)}%`);

  const [headings, setHeadings] = useState<{ top: number; text: string }[]>([]);
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;
    const measure = () => {
      const base = container.getBoundingClientRect().top - container.scrollTop;
      setHeadings(Array.from(container.querySelectorAll<HTMLElement>('.zine-body :is(h1, h2, h3)'))
        .map((el) => ({ top: el.getBoundingClientRect().top - base, text: el.textContent?.trim() ?? '' }))
        .filter((item) => item.text));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    // Images loading change heading positions without resizing the container.
    if (container.firstElementChild) observer.observe(container.firstElementChild);
    return () => observer.disconnect();
  }, [containerRef, note.id, note.content]);

  const jump = (top: number) =>
    containerRef?.current?.scrollTo({ top: Math.max(0, top - 24), behavior: reduceMotion ? 'auto' : 'smooth' });

  const scrub = (event: React.MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const container = containerRef?.current;
    if (!container) return;
    const fraction = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    container.scrollTo({ top: fraction * (container.scrollHeight - container.clientHeight) });
  };

  return (
    <>
      <div className="zine-backdrop absolute inset-0 overflow-hidden pointer-events-none z-0 text-ink" aria-hidden="true">
        <motion.div style={{ ...backdrop, y: backdropY }} className="absolute inset-x-0 top-0 -bottom-40 opacity-[0.055]" />
        {['left-[10%]', 'right-[10%]'].map((side) => (
          <motion.div
            key={side}
            style={{ scaleY: reduceMotion ? 1 : scrollYProgress }}
            className={`absolute ${side} top-0 w-px h-full bg-ink opacity-[0.07] origin-top`}
          />
        ))}
      </div>
      <div className="sticky top-1/2 z-10 flex h-0 justify-end pr-2 pointer-events-none">
        <nav aria-label="Note outline" className="pointer-events-auto self-start -translate-y-1/2 flex flex-col items-center gap-2">
          <span className="vertical-text font-mono text-[11px] text-muted">Outline</span>
          <div
            onClick={scrub}
            title="Click to scroll"
            className="relative h-40 w-6 flex justify-center cursor-pointer"
          >
            <div className="absolute top-0 bottom-0 w-px bg-ink/25" />
            {headings.map((item, i) => (
              <button
                key={`${item.text}-${i}`}
                type="button"
                title={item.text}
                aria-label={`Jump to ${item.text}`}
                onClick={(event) => { event.stopPropagation(); jump(item.top); }}
                style={{ top: `${Math.min(98, (item.top / Math.max(1, containerRef?.current?.scrollHeight ?? 1)) * 100)}%` }}
                className="absolute -translate-y-1/2 grid h-4 w-6 place-items-center"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-ink/40 hover:bg-accent" />
              </button>
            ))}
            <motion.div style={{ top: progressTop }} className="absolute left-2 -mt-1 h-2 w-2 rounded-full bg-accent pointer-events-none" />
          </div>
          <motion.span className="w-8 text-center font-mono text-[10px] font-semibold text-muted">{progressText}</motion.span>
        </nav>
      </div>
    </>
  );
};
