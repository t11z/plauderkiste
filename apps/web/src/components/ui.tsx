import { LANGUAGES } from '@plauderkiste/shared';
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from 'react';
import { errorKey } from '../api.ts';
import { languageLabel, useI18n } from '../i18n.tsx';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: 'primary' | 'plain' | 'danger' };

export function Button({ look = 'plain', type = 'button', className = '', ...rest }: ButtonProps) {
  return <button type={type} className={`button button-${look} ${className}`} {...rest} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string, hintId?: string) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, hintId)}
      {hint && (
        <p className="hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <p className="error" role="alert">
      {t(errorKey(error))}
    </p>
  );
}

/** Runs one asynchronous action at a time and keeps its failure for display. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}

/** A removal asks once more, in place, instead of opening a dialog. */
export function ConfirmRemove({
  question,
  label,
  confirmLabel,
  busy,
  onConfirm,
}: {
  question: string;
  label: string;
  /** What the second press says, where "remove" is not the word for it. */
  confirmLabel?: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button look="danger" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <fieldset className="confirm">
      <legend>{question}</legend>
      <Button look="danger" disabled={busy} onClick={onConfirm}>
        {confirmLabel ?? t('app.confirmRemove')}
      </Button>
      <Button onClick={() => setAsking(false)}>{t('app.keep')}</Button>
    </fieldset>
  );
}

export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  const id = useId();
  return (
    <div className="language-switch">
      <label htmlFor={id}>{t('app.language')}</label>
      <select id={id} value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}>
        {LANGUAGES.map((code) => (
          <option key={code} value={code}>
            {languageLabel(code, t)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The width below which the sheets are laid out for a phone held upright. styles.css has the same number. */
const NARROW = '(width < 640px)';

export function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(NARROW);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => window.matchMedia(NARROW).matches,
  );
}

/**
 * A section of a sheet. On a phone the sections would make one very long page, so there each one
 * folds away under its heading and opens with a tap. What is inside stays as it is while it is
 * folded, also a form that is half filled in.
 */
export function Part({
  id,
  title,
  folds = true,
  startsOpen = false,
  children,
}: {
  id: string;
  title: string;
  /** False for what is always in view, also on a phone. */
  folds?: boolean;
  /** On a phone: open from the start, because something in it asks for attention. */
  startsOpen?: boolean;
  children: ReactNode;
}) {
  const narrow = useNarrow();
  const bodyId = useId();
  const [open, setOpen] = useState(startsOpen);
  const folding = folds && narrow;
  return (
    <section aria-labelledby={id} className={folding ? 'is-folding' : undefined}>
      <h2 id={id}>
        {folding ? (
          <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
            {title}
          </button>
        ) : (
          title
        )}
      </h2>
      <div id={bodyId} className="part" hidden={folding && !open}>
        {children}
      </div>
    </section>
  );
}

/**
 * Brings an element into view whose beginning lies above the window: a form that takes the place of
 * a long row, or the row that comes back after a long form. Given as a ref, it runs once per element.
 */
export function bringIntoView(element: HTMLElement | null): void {
  if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: 'start' });
}

/** A finger leaves nothing hovering, so what a tap has brought up goes with the next tap beside it. */
export function useTapBeside(ref: RefObject<Element | null>, active: boolean, onBeside: () => void): void {
  useEffect(() => {
    if (!active) return;
    const tapped = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) onBeside();
    };
    document.addEventListener('pointerdown', tapped);
    return () => document.removeEventListener('pointerdown', tapped);
  }, [ref, active, onBeside]);
}

/** Frame for the calm, parent-facing pages: one column, the language switch at the bottom. */
export function Sheet({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <main className={`sheet${wide ? ' sheet-wide' : ''}`}>
      <h1>{title}</h1>
      {children}
      <footer>
        <LanguageSwitch />
      </footer>
    </main>
  );
}
