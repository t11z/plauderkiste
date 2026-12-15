import type {
  LlmSettings,
  ModelInfo,
  ModelTest,
  Notice,
  ParentOverview,
  ProviderId,
  ProviderStatus,
} from '@plauderkiste/shared';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Button, ConfirmRemove, ErrorNote, Field, useTask } from '../components/ui.tsx';
import { type TextKey, type Translate, useI18n } from '../i18n.tsx';

/** Runs a change, then reloads the overview. A parent session that ran out leads back to the passkey gate. */
type Act = (change: () => Promise<unknown>) => Promise<void>;

/** The fake needs no setting up: it is what runs while no model is chosen. */
type RealProvider = Exclude<ProviderId, 'fake'>;
const isReal = (status: ProviderStatus): status is ProviderStatus & { id: RealProvider } => status.id !== 'fake';

const PROVIDER_NAMES: Record<ProviderId, TextKey> = {
  anthropic: 'model.provider.anthropic',
  openai: 'model.provider.openai',
  google: 'model.provider.google',
  ollama: 'model.provider.ollama',
  fake: 'model.provider.fake',
};

/** What the provider's terms say about children, in one sentence each (specification section 13.4). */
const TERMS: Partial<Record<ProviderId, TextKey>> = {
  anthropic: 'model.terms.anthropic',
  openai: 'model.terms.openai',
  google: 'model.terms.google',
};

const TEST_RESULTS: Record<ModelTest['problem'], TextKey> = {
  none: 'model.test.ok',
  format: 'model.test.format',
  credentials: 'model.test.credentials',
  unreachable: 'model.test.unreachable',
  other: 'model.test.other',
};

const FAILING_REASONS: Record<string, TextKey> = {
  credentials: 'model.failing.credentials',
  unreachable: 'model.failing.unreachable',
  format: 'model.failing.format',
};

type Open = { provider: RealProvider; what: 'secret' | 'models' } | null;

export function ModelSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t, formatDate } = useI18n();
  const [settings, setSettings] = useState<LlmSettings | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [test, setTest] = useState<ModelTest | null>(null);
  const { busy, error, run } = useTask();

  const load = useCallback(() => run(() => act(async () => setSettings(await api.llm()))), [run, act]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Every change answers with the new settings, except choosing a model, which answers with its test. */
  const change = (task: () => Promise<LlmSettings>) =>
    run(() =>
      act(async () => {
        setSettings(await task());
        setOpen(null);
      }),
    );

  const failing = overview.notices.find((notice) => notice.kind === 'provider-failing');
  const selection = settings?.selection ?? null;

  return (
    <section aria-labelledby="model-title">
      <h2 id="model-title">{t('model.title')}</h2>
      <p>{t('model.intro')}</p>

      {failing && (
        <Failing
          notice={failing}
          date={formatDate(failing.at)}
          onDismiss={() => run(() => act(() => api.dismissNotice(failing.kind)))}
        />
      )}

      {settings && (
        <>
          {selection ? (
            <div className="row">
              <div className="row-text">
                <strong>
                  {t('model.current', { provider: t(PROVIDER_NAMES[selection.provider]), model: selection.model })}
                </strong>
              </div>
              <div className="row-actions">
                <Button
                  disabled={busy}
                  onClick={() => {
                    setTest(null);
                    void change(api.clearModel);
                  }}
                >
                  {t('model.toDemo')}
                </Button>
              </div>
            </div>
          ) : (
            <p className="notice">{t('model.demo')}</p>
          )}
          {test && (
            <p className={test.ok ? 'notice' : 'warning'} role="status">
              {t(TEST_RESULTS[test.problem], { seconds: (test.ms / 1000).toFixed(1) })}
            </p>
          )}

          <h3>{t('model.providers')}</h3>
          <ul className="rows">
            {settings.providers.filter(isReal).map((status) => {
              const terms = TERMS[status.id];
              return (
                <li key={status.id} className="provider">
                  <div className="row">
                    <div className="row-text">
                      <strong>{t(PROVIDER_NAMES[status.id])}</strong>
                      <span>{describe(status, t)}</span>
                    </div>
                    <div className="row-actions">
                      {status.keySource !== 'environment' && (
                        <Button disabled={busy} onClick={() => setOpen({ provider: status.id, what: 'secret' })}>
                          {t(secretLabel(status))}
                        </Button>
                      )}
                      {status.ready && (
                        <Button
                          look="primary"
                          disabled={busy}
                          onClick={() => setOpen({ provider: status.id, what: 'models' })}
                        >
                          {t('model.choose')}
                        </Button>
                      )}
                      {status.keySource === 'stored' && (
                        <ConfirmRemove
                          label={t('model.removeKey')}
                          question={t('model.removeKeyQuestion', { provider: t(PROVIDER_NAMES[status.id]) })}
                          busy={busy}
                          onConfirm={() => void change(() => api.removeProviderKey(status.id))}
                        />
                      )}
                      {status.id === 'ollama' && status.baseUrl && (
                        <ConfirmRemove
                          label={t('model.removeAddress')}
                          question={t('model.removeAddressQuestion')}
                          busy={busy}
                          onConfirm={() => void change(api.clearOllamaUrl)}
                        />
                      )}
                    </div>
                  </div>
                  {terms && (
                    <p className="hint">
                      {t(terms)} {t('model.terms.note')}{' '}
                      {status.termsUrl && (
                        <a className="link" href={status.termsUrl} target="_blank" rel="noreferrer noopener">
                          {t('model.terms.link')}
                        </a>
                      )}
                    </p>
                  )}
                  {open?.provider === status.id && open.what === 'secret' && (
                    <SecretForm
                      status={status}
                      onCancel={() => setOpen(null)}
                      onSubmit={(value) =>
                        change(() =>
                          status.id === 'ollama' ? api.setOllamaUrl(value) : api.storeProviderKey(status.id, value),
                        )
                      }
                      busy={busy}
                    />
                  )}
                  {open?.provider === status.id && open.what === 'models' && (
                    <ModelPicker
                      provider={status.id}
                      current={selection?.provider === status.id ? selection.model : null}
                      onCancel={() => setOpen(null)}
                      onPicked={(result) => {
                        setTest(result);
                        setOpen(null);
                        void load();
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ErrorNote error={error} />
    </section>
  );
}

function describe(status: ProviderStatus, t: Translate): string {
  if (status.id === 'ollama') {
    return status.baseUrl ? t('model.address', { url: status.baseUrl }) : t('model.addressMissing');
  }
  if (status.keySource === 'environment') return t('model.keyFromEnvironment');
  return t(status.keySource === 'stored' ? 'model.keyStored' : 'model.keyMissing');
}

function secretLabel(status: ProviderStatus): TextKey {
  if (status.id === 'ollama') return status.baseUrl ? 'model.changeAddress' : 'model.setAddress';
  return status.keySource === 'stored' ? 'model.replaceKey' : 'model.setKey';
}

function Failing({ notice, date, onDismiss }: { notice: Notice; date: string; onDismiss: () => void }) {
  const { t } = useI18n();
  return (
    <div className="warning" role="status">
      <p>
        {t('model.failing', { date })} {t(FAILING_REASONS[notice.detail] ?? 'model.failing.other')}
      </p>
      <Button onClick={onDismiss}>{t('model.dismiss')}</Button>
    </div>
  );
}

/** One field for what a provider needs: a key, or for the local server its address. The value goes to the server and is not kept here. */
function SecretForm({
  status,
  busy,
  onCancel,
  onSubmit,
}: {
  status: ProviderStatus;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (value: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const local = status.id === 'ollama';
  const [value, setValue] = useState(local ? (status.baseUrl ?? '') : '');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) void onSubmit(value.trim());
  };

  return (
    <form className="panel stack" onSubmit={submit}>
      <Field
        label={t(local ? 'model.addressLabel' : 'model.key')}
        hint={t(local ? 'model.addressHint' : 'model.keyHint')}
      >
        {(id, hintId) => (
          <input
            id={id}
            aria-describedby={hintId}
            type={local ? 'url' : 'password'}
            value={value}
            required
            maxLength={500}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
      </Field>
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        <Button onClick={onCancel}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

/** The provider's current models, loaded when the list opens. Saving runs one test call on the server. */
function ModelPicker({
  provider,
  current,
  onCancel,
  onPicked,
}: {
  provider: RealProvider;
  current: string | null;
  onCancel: () => void;
  onPicked: (result: ModelTest) => void;
}) {
  const { t } = useI18n();
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [model, setModel] = useState('');
  const { busy, error, run } = useTask();

  useEffect(() => {
    void run(async () => {
      const list = await api.models(provider);
      setModels(list);
      const preset = list.find((entry) => entry.id === current) ?? list.find((entry) => entry.recommended) ?? list[0];
      setModel(preset?.id ?? '');
    });
  }, [provider, current, run]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (model) void run(async () => onPicked(await api.selectModel({ provider, model })));
  };

  return (
    <form className="panel stack" onSubmit={submit}>
      {!models && !error && <p>{t('model.loading')}</p>}
      {models?.length === 0 && <p className="empty">{t('model.none')}</p>}
      {models && models.length > 0 && (
        <Field label={t('model.model')} hint={t('model.modelHint')}>
          {(id, hintId) => (
            <select id={id} aria-describedby={hintId} value={model} onChange={(event) => setModel(event.target.value)}>
              {models.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.recommended ? t('model.recommended', { name: entry.name }) : entry.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <ErrorNote error={error} />
      <div className="actions">
        {models && models.length > 0 && (
          <Button look="primary" type="submit" disabled={busy}>
            {t(busy ? 'model.testing' : 'model.use')}
          </Button>
        )}
        <Button onClick={onCancel}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}
