import type { ProfileCard } from '@plauderkiste/shared';
import { AvatarPicture } from '../components/Avatar.tsx';
import { useI18n } from '../i18n.tsx';

/** The child's way in: no typing, no secret, just a tap on the own picture. */
export function ProfilesView({
  profiles,
  onPick,
  onParents,
}: {
  profiles: ProfileCard[];
  onPick: (id: string) => void;
  onParents: () => void;
}) {
  const { t } = useI18n();
  return (
    <main className="playground">
      <h1>{profiles.length > 0 ? t('profiles.title') : t('app.name')}</h1>
      {profiles.length === 0 && <p className="playground-note">{t('profiles.empty')}</p>}
      <ul className="profile-list">
        {profiles.map((profile) => (
          <li key={profile.id}>
            <button type="button" className="profile-button" onClick={() => onPick(profile.id)}>
              <AvatarPicture avatar={profile.avatar} size={148} />
              <span>{profile.nickname}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="parents-door" onClick={onParents}>
        {t('profiles.parents')}
      </button>
    </main>
  );
}
