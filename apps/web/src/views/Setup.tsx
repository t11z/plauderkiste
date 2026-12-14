import { NAME_MAX_LENGTH } from '@plauderkiste/shared';
import { type FormEvent, useState } from 'react';
import { api } from '../api.ts';
import { Button, ErrorNote, Field, Sheet, useTask } from '../components/ui.tsx';
import { useI18n } from '../i18n.tsx';

/** First-time setup, and the way back in when every passkey is lost: both need a code from the operator. */
export function SetupView({
  recovery,
  onDone,
  onBack,
}: {
  recovery: boolean;
  onDone: () => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const { busy, error, run } = useTask();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.setup(code, name.trim());
      onDone();
    });
  };

  return (
    <Sheet title={t('setup.title')}>
      <p>{t(recovery ? 'setup.recoveryIntro' : 'setup.intro')}</p>
      <form onSubmit={submit} className="stack">
        <Field label={t('setup.code')} hint={recovery ? undefined : t('setup.codeHint')}>
          {(id, hintId) => (
            <input
              id={id}
              aria-describedby={hintId}
              className="code-input"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
            />
          )}
        </Field>
        <Field label={t('setup.name')} hint={t('setup.nameHint')}>
          {(id, hintId) => (
            <input
              id={id}
              aria-describedby={hintId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={NAME_MAX_LENGTH}
              autoComplete="off"
              required
            />
          )}
        </Field>
        <ErrorNote error={error} />
        <div className="actions">
          <Button look="primary" type="submit" disabled={busy}>
            {t('setup.submit')}
          </Button>
          {onBack && <Button onClick={onBack}>{t('app.back')}</Button>}
        </div>
      </form>
    </Sheet>
  );
}
