import { type FormEvent, useState } from 'react';
import { Button, ErrorNote, Field, Sheet } from '../components/ui.tsx';
import { useI18n } from '../i18n.tsx';

/** What an unpaired device shows: nothing about the household, only the two ways in. */
export function LandingView({
  busy,
  error,
  onRedeem,
  onParents,
}: {
  busy: boolean;
  error: unknown;
  onRedeem: (code: string) => void;
  onParents: () => void;
}) {
  const { t } = useI18n();
  const [code, setCode] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onRedeem(code);
  };

  return (
    <Sheet title={t('landing.title')}>
      <p>{t('landing.intro')}</p>
      <form onSubmit={submit} className="stack">
        <Field label={t('landing.code')}>
          {(id) => (
            <input
              id={id}
              className="code-input"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          )}
        </Field>
        <ErrorNote error={error} />
        <div className="actions">
          <Button look="primary" type="submit" disabled={busy}>
            {t('landing.redeem')}
          </Button>
          <Button onClick={onParents}>{t('landing.parents')}</Button>
        </div>
      </form>
    </Sheet>
  );
}
