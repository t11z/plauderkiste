import { type ReactNode, useLayoutEffect, useRef } from 'react';

/**
 * What hangs at the top of the wall, one below the other: the help card and the short notes of the
 * room. The stage learns how far down they reach, so that a speech bubble starts below them.
 */
export function WallNotes({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const notes = ref.current;
    const stage = notes?.closest<HTMLElement>('.stage');
    if (!notes || !stage) return;
    const tell = () => {
      const reach = notes.offsetHeight === 0 ? 0 : notes.offsetTop + notes.offsetHeight;
      stage.style.setProperty('--notes', `${reach}px`);
    };
    tell();
    const observer = new ResizeObserver(tell);
    observer.observe(notes);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="wall-notes">
      {children}
    </div>
  );
}
