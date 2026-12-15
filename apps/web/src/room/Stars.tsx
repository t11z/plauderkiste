import type { Translate } from '../i18n.tsx';

/** A five-pointed star with the round corners of everything else in the room. */
export function StarShape({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M24 6L29.2 18.4L42.5 19.5L32.4 28.2L35.5 41.3L24 34.3L12.5 41.3L15.6 28.2L5.5 19.5L18.8 18.4Z" />
    </svg>
  );
}

/**
 * How many stars the child has to spend (specification sections 8.3 and 8.4). It appears with the
 * first star: a child that has none yet is not shown an empty counter to fill. Once the child has
 * taken something from the star shop the counter stays, also at zero, because it is the way in.
 */
export function StarCount({ count, always = false, t }: { count: number; always?: boolean; t: Translate }) {
  if (count <= 0 && !always) return null;
  return (
    // The key restarts the small bounce whenever the number changes.
    <span key={count} className="star-count">
      <StarShape className="star" />
      <span aria-hidden="true">{Math.max(count, 0)}</span>
      <span className="visually-hidden">{t('stars.count', { count: Math.max(count, 0) })}</span>
    </span>
  );
}

const SLOTS = ['first', 'second', 'third'] as const;

/**
 * The moment a quest is completed: one to three stars pop up in the middle of the room and drop
 * towards the counter. The sentence under them says what happened, also to a screen reader.
 */
export function StarBurst({ earned, t }: { earned: number; t: Translate }) {
  const stars = SLOTS.slice(0, Math.min(Math.max(earned, 1), 3));
  return (
    <div className="star-burst" role="status">
      <div className="star-row">
        {stars.map((slot) => (
          <StarShape key={slot} className="star burst-star" />
        ))}
      </div>
      <p>{t(`stars.earned.${stars.length as 1 | 2 | 3}`)}</p>
    </div>
  );
}
