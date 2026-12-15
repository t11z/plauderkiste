import type { HelplineCard } from '@plauderkiste/shared';
import { useState } from 'react';
import type { Translate } from '../i18n.tsx';

/** A heart in a circle: the sign of the card, also when it is put away. */
function Sign() {
  return (
    <svg className="help-sign" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="22" />
      <path d="M24 36C16.5 30.7 13 26.9 13 22.5C13 19.4 15.4 17 18.5 17C20.7 17 22.8 18.2 24 20.1C25.2 18.2 27.3 17 29.5 17C32.6 17 35 19.4 35 22.5C35 26.9 31.5 30.7 24 36Z" />
    </svg>
  );
}

/**
 * The calm card that appears after a serious worry (specification section 10.5). It says to talk
 * to a trusted grown-up and, where the parents set a country with a checked entry, names the
 * helpline with its number. It stays for the rest of the session. The child can put it away, and
 * then a small sign stays in its place that brings it back.
 *
 * The number is text and not a link: nothing in the child view leads out of the application.
 */
export function HelpCard({ card, t }: { card: HelplineCard; t: Translate }) {
  const [open, setOpen] = useState(true);
  if (!open) {
    return (
      <button type="button" className="help-tab" aria-label={t('help.open')} onClick={() => setOpen(true)}>
        <Sign />
      </button>
    );
  }
  return (
    <section className="help-card" role="status" aria-label={t('help.title')}>
      <Sign />
      <p className="help-text">
        <strong>{t('help.title')}</strong>
        <span>{t('help.trusted')}</span>
      </p>
      {card.entry && (
        <p className="help-call">
          <span>{t('help.call')}</span>
          <span className="help-line">
            <span className="help-name">{card.entry.name}</span>
            <span className="help-number">{card.entry.number}</span>
          </span>
        </p>
      )}
      <button type="button" className="help-fold" aria-label={t('help.fold')} onClick={() => setOpen(false)}>
        ×
      </button>
    </section>
  );
}
