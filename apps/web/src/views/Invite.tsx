import { NAME_MAX_LENGTH } from '@plauderkiste/shared';
import { type FormEvent, useState } from 'react';
import { api } from '../api.ts';
import { Button, ErrorNote, Field, Sheet, useTask } from '../components/ui.tsx';
import { useI18n } from '../i18n.tsx';

export type InvitationEntry = { kind: 'invite' | 'passkey'; token: string };

/** Lands here from an invitation link: a new parent account, or one more passkey for an existing one. */
export function InviteView({
  entry,
  onDone,
  onCancel,
}: {
  entry: InvitationEntry;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const { busy, error, run } = useTask();
  const newParent = entry.kind === 'invite';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.acceptInvitation(entry.token, newParent ? name.trim() : undefined);
      onDone();
    });
  };

  return (
    <Sheet title={t(newParent ? 'invite.parentTitle' : 'invite.passkeyTitle')}>
      <p>{t(newParent ? 'invite.parentIntro' : 'invite.passkeyIntro')}</p>
      <form onSubmit={submit} className="stack">
        {newParent && (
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
        )}
        <ErrorNote error={error} />
        <div className="actions">
          <Button look="primary" type="submit" disabled={busy}>
            {t('setup.submit')}
          </Button>
          <Button onClick={onCancel}>{t('app.cancel')}</Button>
        </div>
      </form>
    </Sheet>
  );
}
