import type { Room } from '@plauderkiste/shared';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { AvatarPicture } from '../components/Avatar.tsx';
import { isUiLanguage, translator, useI18n } from '../i18n.tsx';

/** The crate from the inside, before anyone has moved in: plank wall, honey floor, raspberry rug, moving boxes. */
function EmptyRoom() {
  const planks = [0, 200, 400, 600, 800, 1000, 1200, 1400];
  return (
    <svg
      className="room-picture"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="1600" height="640" fill="#AEB8F2" />
      {planks.map((x) => (
        <rect key={x} x={x} width="4" height="640" fill="#9AA6EA" />
      ))}
      <rect y="640" width="1600" height="260" fill="#E8B877" />
      <rect y="640" width="1600" height="16" fill="#C9934E" />
      <ellipse cx="800" cy="778" rx="520" ry="88" fill="#E0527B" />
      <ellipse
        cx="800"
        cy="778"
        rx="452"
        ry="66"
        fill="none"
        stroke="#F4A3BB"
        strokeWidth="8"
        strokeDasharray="4 26"
        strokeLinecap="round"
      />
      <g transform="translate(1130 520)">
        <rect width="230" height="170" rx="10" fill="#D9A25F" />
        <rect width="230" height="38" rx="10" fill="#C9934E" />
        <rect x="96" width="38" height="170" fill="#F3DDB6" opacity=".75" />
        <rect x="40" y="-112" width="170" height="124" rx="10" fill="#E3B274" />
        <rect x="40" y="-112" width="170" height="30" rx="10" fill="#C9934E" />
        <rect x="108" y="-112" width="34" height="124" fill="#F3DDB6" opacity=".75" />
      </g>
      <g transform="translate(250 560)">
        <rect width="200" height="140" rx="10" fill="#E3B274" />
        <rect width="200" height="32" rx="10" fill="#C9934E" />
        <rect x="82" width="36" height="140" fill="#F3DDB6" opacity=".75" />
      </g>
    </svg>
  );
}

export function RoomView({ childId, onLeave }: { childId: string; onLeave: () => void }) {
  const { language, t } = useI18n();
  const [room, setRoom] = useState<Room | null>(null);

  useEffect(() => {
    let current = true;
    api.room(childId).then(
      (result) => {
        if (current) setRoom(result);
      },
      // The profile is gone or the device was unpaired in the meantime: back to the start, which sorts it out.
      () => {
        if (current) onLeave();
      },
    );
    return () => {
      current = false;
    };
  }, [childId, onLeave]);

  if (!room) return <main className="playground" aria-busy="true" />;

  // The room speaks the child's language as far as the interface knows it already.
  const say = isUiLanguage(room.child.language) ? translator(room.child.language) : translator(language);
  const roomLanguage = isUiLanguage(room.child.language) ? room.child.language : language;

  return (
    <main className="room" lang={roomLanguage}>
      <EmptyRoom />
      <header className="room-bar">
        <span className="room-child">
          <AvatarPicture avatar={room.child.avatar} size={56} />
          {room.child.nickname}
        </span>
        <button type="button" className="room-leave" onClick={onLeave} lang={language}>
          {t('room.leave')}
        </button>
      </header>
      <div className="bubble">
        <h1>{say('room.hello', { name: room.child.nickname })}</h1>
        <p>{say('room.empty')}</p>
      </div>
    </main>
  );
}
