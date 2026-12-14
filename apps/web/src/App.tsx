import type { AppState } from '@plauderkiste/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { ErrorNote, Sheet, useTask } from './components/ui.tsx';
import { useI18n } from './i18n.tsx';
import { type InvitationEntry, InviteView } from './views/Invite.tsx';
import { LandingView } from './views/Landing.tsx';
import { ParentArea } from './views/ParentArea.tsx';
import { ProfilesView } from './views/Profiles.tsx';
import { RoomView } from './views/Room.tsx';
import { SetupView } from './views/Setup.tsx';

type Route = { name: 'home' } | { name: 'parents' } | { name: 'setup' } | { name: 'room'; childId: string };

const PARENTS_PATH = '/parents';

function parseRoute(pathname: string): Route {
  if (pathname === PARENTS_PATH) return { name: 'parents' };
  if (pathname === '/setup') return { name: 'setup' };
  const room = /^\/room\/([\w-]+)$/.exec(pathname);
  if (room?.[1]) return { name: 'room', childId: room[1] };
  return { name: 'home' };
}

type Entry = InvitationEntry | { kind: 'pair'; code: string } | null;

/**
 * Invitation and pairing links carry their secret in the fragment. It is read once when the page
 * loads and removed from the address bar right away, so it does not linger in the history.
 */
function takeEntry(): Entry {
  const match = /^#(invite|passkey|pair)=([\w-]+)$/.exec(location.hash);
  if (!match?.[1] || !match[2]) return null;
  history.replaceState(null, '', location.pathname);
  return match[1] === 'pair'
    ? { kind: 'pair', code: match[2] }
    : { kind: match[1] as InvitationEntry['kind'], token: match[2] };
}

const entry = takeEntry();

export function App() {
  const { t } = useI18n();
  const [route, setRoute] = useState<Route>(() => parseRoute(location.pathname));
  const [state, setState] = useState<AppState | null>(null);
  const [invitation, setInvitation] = useState<InvitationEntry | null>(entry && entry.kind !== 'pair' ? entry : null);
  const loading = useTask();
  const pairing = useTask();
  const path = useRef(location.pathname);

  /** Every way out of the parent area ends the parent session; the next entry needs the passkey again. */
  const moved = useCallback((next: string) => {
    if (path.current === PARENTS_PATH && next !== PARENTS_PATH) void api.logout().catch(() => undefined);
    path.current = next;
    setRoute(parseRoute(next));
  }, []);

  const navigate = useCallback(
    (next: string) => {
      if (next !== location.pathname) history.pushState(null, '', next);
      moved(next);
    },
    [moved],
  );

  useEffect(() => {
    const onPop = () => moved(location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [moved]);

  const { run: runLoading } = loading;
  const refresh = useCallback(() => runLoading(async () => setState(await api.state())), [runLoading]);

  const { run: runPairing } = pairing;
  const redeem = useCallback(
    (code: string) =>
      runPairing(async () => {
        setState(await api.redeemPairingCode(code));
        navigate('/');
      }),
    [runPairing, navigate],
  );

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void refresh().then(() => {
      if (entry?.kind === 'pair') void redeem(entry.code);
    });
  }, [refresh, redeem]);

  const goHome = useCallback(() => navigate('/'), [navigate]);
  const openParents = useCallback(() => navigate(PARENTS_PATH), [navigate]);

  if (!state) {
    return (
      <Sheet title={t('app.name')}>
        {loading.error ? <ErrorNote error={loading.error} /> : <p>{t('app.loading')}</p>}
      </Sheet>
    );
  }

  if (invitation) {
    const close = () => {
      setInvitation(null);
      void refresh();
    };
    return (
      <InviteView
        entry={invitation}
        onCancel={close}
        onDone={() => {
          close();
          openParents();
        }}
      />
    );
  }

  if (state.setupNeeded || route.name === 'setup') {
    return (
      <SetupView
        recovery={!state.setupNeeded}
        onBack={state.setupNeeded ? undefined : goHome}
        onDone={() => {
          void refresh();
          openParents();
        }}
      />
    );
  }

  if (route.name === 'parents') {
    return <ParentArea onLeave={goHome} onDeviceChange={refresh} onRecover={() => navigate('/setup')} />;
  }

  if (state.profiles === null) {
    return <LandingView busy={pairing.busy} error={pairing.error} onRedeem={redeem} onParents={openParents} />;
  }

  if (route.name === 'room' && state.profiles.some((profile) => profile.id === route.childId)) {
    return (
      <RoomView
        childId={route.childId}
        onLeave={() => {
          void refresh();
          goHome();
        }}
      />
    );
  }

  return <ProfilesView profiles={state.profiles} onPick={(id) => navigate(`/room/${id}`)} onParents={openParents} />;
}
